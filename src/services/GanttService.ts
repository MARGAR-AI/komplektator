// =====================================================
// GANTT CHART SERVICE FOR MARKETING CAMPAIGNS
// =====================================================

import { supabase } from '../../supabase-config';
import {
  CampaignTask,
  EnhancedCampaignTask,
  TaskDependency,
  TaskValidationStep,
  TaskAssignment,
  TaskActivityLog,
  GanttFilter
} from '../types/gantt';

export class GanttService {
  // =====================================================
  // CAMPAIGN TASKS CRUD
  // =====================================================

  /**
   * Get all tasks for a campaign with enhanced data
   */
  static async getCampaignTasks(campaignId: string, filter?: GanttFilter): Promise<EnhancedCampaignTask[]> {
    try {
      console.log('🎯 Fetching campaign tasks for:', campaignId);

      // Try the enhanced view with products first, fallback to assignments view, then basic table
      let query = supabase
        .from('campaign_tasks_with_products')
        .select('*')
        .eq('campaign_id', campaignId)
        .order('start_date', { ascending: true });

      // Apply filters
      if (filter) {
        if (filter.status && filter.status.length > 0) {
          query = query.in('status', filter.status);
        }
        if (filter.priority && filter.priority.length > 0) {
          query = query.in('priority', filter.priority);
        }
        if (filter.task_type && filter.task_type.length > 0) {
          query = query.in('task_type', filter.task_type);
        }
        if (filter.assignee && filter.assignee.length > 0) {
          query = query.in('primary_assignee_id', filter.assignee);
        }
        if (filter.date_range) {
          query = query
            .gte('start_date', filter.date_range.start.toISOString().split('T')[0])
            .lte('end_date', filter.date_range.end.toISOString().split('T')[0]);
        }
        if (filter.search_query) {
          query = query.or(`name.ilike.%${filter.search_query}%,description.ilike.%${filter.search_query}%`);
        }
        if (filter.show_completed === false) {
          query = query.neq('status', 'completed');
        }
        if (filter.show_milestones_only) {
          query = query.eq('is_milestone', true);
        }
      }

      let { data, error } = await query;

      // If view doesn't exist, fallback to basic table
      if (error && (error.message?.includes('relation "campaign_tasks_with_products" does not exist') || error.message?.includes('relation "campaign_tasks_with_assignments" does not exist'))) {
        console.log('📋 Enhanced view not available, using basic table');
        
        let fallbackQuery = supabase
          .from('campaign_tasks')
          .select('*')
          .eq('campaign_id', campaignId)
          .order('start_date', { ascending: true });

        // Reapply filters for fallback
        if (filter) {
          if (filter.status && filter.status.length > 0) {
            fallbackQuery = fallbackQuery.in('status', filter.status);
          }
          if (filter.priority && filter.priority.length > 0) {
            fallbackQuery = fallbackQuery.in('priority', filter.priority);
          }
          if (filter.task_type && filter.task_type.length > 0) {
            fallbackQuery = fallbackQuery.in('task_type', filter.task_type);
          }
          if (filter.date_range) {
            fallbackQuery = fallbackQuery
              .gte('start_date', filter.date_range.start.toISOString().split('T')[0])
              .lte('end_date', filter.date_range.end.toISOString().split('T')[0]);
          }
          if (filter.search_query) {
            fallbackQuery = fallbackQuery.or(`name.ilike.%${filter.search_query}%,description.ilike.%${filter.search_query}%`);
          }
          if (filter.show_completed === false) {
            fallbackQuery = fallbackQuery.neq('status', 'completed');
          }
          if (filter.show_milestones_only) {
            fallbackQuery = fallbackQuery.eq('is_milestone', true);
          }
        }

        const fallbackResult = await fallbackQuery;
        data = fallbackResult.data;
        error = fallbackResult.error;
      }

      if (error) {
        console.error('❌ Error fetching campaign tasks:', error);
        throw error;
      }

      console.log('✅ Fetched', data?.length || 0, 'campaign tasks');
      return (data || []).map(this.enhanceTaskForUI);

    } catch (error) {
      console.error('💥 GanttService.getCampaignTasks error:', error);
      throw error;
    }
  }

  /**
   * Create a new task
   */
  static async createTask(task: Omit<CampaignTask, 'id' | 'created_at' | 'updated_at'>): Promise<CampaignTask> {
    try {
      console.log('🆕 Creating new task:', task.name);

      const { data, error } = await supabase
        .from('campaign_tasks')
        .insert([{
          ...task,
          created_by: (await supabase.auth.getUser()).data.user?.id
        }])
        .select()
        .single();

      if (error) {
        console.error('❌ Error creating task:', error);
        throw error;
      }

      console.log('✅ Task created:', data.id);
      
      // Log activity
      await this.logActivity(data.id, 'created', 'Task created', { task_name: task.name });

      return data;

    } catch (error) {
      console.error('💥 GanttService.createTask error:', error);
      throw error;
    }
  }

  /**
   * Update a task
   */
  static async updateTask(taskId: string, updates: Partial<CampaignTask>): Promise<CampaignTask> {
    try {
      console.log('📝 Updating task:', taskId, updates);

      // Get current task for comparison
      const { data: currentTask } = await supabase
        .from('campaign_tasks')
        .select('*')
        .eq('id', taskId)
        .single();

      const { data, error } = await supabase
        .from('campaign_tasks')
        .update({
          ...updates,
          updated_by: (await supabase.auth.getUser()).data.user?.id
        })
        .eq('id', taskId)
        .select()
        .single();

      if (error) {
        console.error('❌ Error updating task:', error);
        throw error;
      }

      console.log('✅ Task updated:', taskId);

      // Log significant changes
      if (updates.status && currentTask?.status !== updates.status) {
        await this.logActivity(taskId, 'status_changed', `Status changed from ${currentTask?.status} to ${updates.status}`, {
          old_status: currentTask?.status,
          new_status: updates.status
        });
      }

      return data;

    } catch (error) {
      console.error('💥 GanttService.updateTask error:', error);
      throw error;
    }
  }

  /**
   * Delete a task and its dependencies
   */
  static async deleteTask(taskId: string): Promise<void> {
    try {
      console.log('🗑️ Deleting task:', taskId);

      // Delete dependencies first
      await supabase
        .from('task_dependencies')
        .delete()
        .or(`predecessor_task_id.eq.${taskId},successor_task_id.eq.${taskId}`);

      // Delete the task (cascades will handle related records)
      const { error } = await supabase
        .from('campaign_tasks')
        .delete()
        .eq('id', taskId);

      if (error) {
        console.error('❌ Error deleting task:', error);
        throw error;
      }

      console.log('✅ Task deleted:', taskId);

    } catch (error) {
      console.error('💥 GanttService.deleteTask error:', error);
      throw error;
    }
  }

  // =====================================================
  // TASK DEPENDENCIES CRUD
  // =====================================================

  /**
   * Get dependencies for a campaign
   */
  static async getCampaignDependencies(campaignId: string): Promise<TaskDependency[]> {
    try {
      console.log('🔗 Fetching dependencies for campaign:', campaignId);

      // First get all tasks for this campaign
      const { data: campaignTasks } = await supabase
        .from('campaign_tasks')
        .select('id')
        .eq('campaign_id', campaignId);

      if (!campaignTasks || campaignTasks.length === 0) {
        console.log('✅ No tasks found, returning empty dependencies');
        return [];
      }

      const taskIds = campaignTasks.map(t => t.id);

      // Then get dependencies for these tasks
      const { data, error } = await supabase
        .from('task_dependencies')
        .select('*')
        .or(`predecessor_task_id.in.(${taskIds.join(',')}),successor_task_id.in.(${taskIds.join(',')})`);

      if (error) {
        console.error('❌ Error fetching dependencies:', error);
        throw error;
      }

      console.log('✅ Fetched', data?.length || 0, 'dependencies');
      console.log('🔗 Dependencies data:', data);
      return data || [];

    } catch (error) {
      console.error('💥 GanttService.getCampaignDependencies error:', error);
      throw error;
    }
  }

  /**
   * Create a task dependency
   */
  static async createDependency(dependency: Omit<TaskDependency, 'id' | 'created_at'>): Promise<TaskDependency> {
    try {
      console.log('🔗 Creating dependency:', dependency);

      // Check for circular dependencies
      if (await this.wouldCreateCircularDependency(dependency.predecessor_task_id, dependency.successor_task_id)) {
        throw new Error('This dependency would create a circular reference');
      }

      const { data, error } = await supabase
        .from('task_dependencies')
        .insert([{
          ...dependency,
          created_by: (await supabase.auth.getUser()).data.user?.id
        }])
        .select()
        .single();

      if (error) {
        console.error('❌ Error creating dependency:', error);
        throw error;
      }

      console.log('✅ Dependency created:', data.id);

      // Log activity for both tasks
      await this.logActivity(dependency.predecessor_task_id, 'dependency_added', 'Dependency added as predecessor');
      await this.logActivity(dependency.successor_task_id, 'dependency_added', 'Dependency added as successor');

      // Auto-adjust successor task dates if needed
      await this.adjustTaskDatesForDependency(data);

      return data;

    } catch (error) {
      console.error('💥 GanttService.createDependency error:', error);
      throw error;
    }
  }

  /**
   * Delete a dependency
   */
  static async deleteDependency(dependencyId: string): Promise<void> {
    try {
      console.log('🗑️ Deleting dependency:', dependencyId);

      // Get dependency details for logging
      const { data: dependency } = await supabase
        .from('task_dependencies')
        .select('*')
        .eq('id', dependencyId)
        .single();

      const { error } = await supabase
        .from('task_dependencies')
        .delete()
        .eq('id', dependencyId);

      if (error) {
        console.error('❌ Error deleting dependency:', error);
        throw error;
      }

      console.log('✅ Dependency deleted:', dependencyId);

      // Log activity
      if (dependency) {
        await this.logActivity(dependency.predecessor_task_id, 'dependency_removed', 'Dependency removed');
        await this.logActivity(dependency.successor_task_id, 'dependency_removed', 'Dependency removed');
      }

    } catch (error) {
      console.error('💥 GanttService.deleteDependency error:', error);
      throw error;
    }
  }

  // =====================================================
  // TASK VALIDATION STEPS CRUD
  // =====================================================

  /**
   * Get validation steps for a task
   */
  static async getTaskValidationSteps(taskId: string): Promise<TaskValidationStep[]> {
    try {
      const { data, error } = await supabase
        .from('task_validation_steps')
        .select('*')
        .eq('task_id', taskId)
        .order('step_order', { ascending: true });

      if (error) throw error;
      return data || [];

    } catch (error) {
      console.error('💥 GanttService.getTaskValidationSteps error:', error);
      throw error;
    }
  }

  /**
   * Create a validation step
   */
  static async createValidationStep(step: Omit<TaskValidationStep, 'id' | 'created_at' | 'updated_at'>): Promise<TaskValidationStep> {
    try {
      const { data, error } = await supabase
        .from('task_validation_steps')
        .insert([{
          ...step,
          created_by: (await supabase.auth.getUser()).data.user?.id
        }])
        .select()
        .single();

      if (error) throw error;
      return data;

    } catch (error) {
      console.error('💥 GanttService.createValidationStep error:', error);
      throw error;
    }
  }

  /**
   * Update validation step status
   */
  static async updateValidationStep(stepId: string, updates: Partial<TaskValidationStep>): Promise<TaskValidationStep> {
    try {
      const { data, error } = await supabase
        .from('task_validation_steps')
        .update(updates)
        .eq('id', stepId)
        .select()
        .single();

      if (error) throw error;

      // Update task progress if all steps completed
      if (updates.status === 'completed') {
        await this.updateTaskProgressFromValidation(data.task_id);
      }

      return data;

    } catch (error) {
      console.error('💥 GanttService.updateValidationStep error:', error);
      throw error;
    }
  }

  // =====================================================
  // TASK ASSIGNMENTS CRUD
  // =====================================================

  /**
   * Get task assignments
   */
  static async getTaskAssignments(taskId: string): Promise<TaskAssignment[]> {
    try {
      const { data, error } = await supabase
        .from('task_assignments')
        .select('*')
        .eq('task_id', taskId);

      if (error) throw error;
      return data || [];

    } catch (error) {
      console.error('💥 GanttService.getTaskAssignments error:', error);
      throw error;
    }
  }

  /**
   * Assign user to task
   */
  static async assignUserToTask(assignment: Omit<TaskAssignment, 'id' | 'created_at'>): Promise<TaskAssignment> {
    try {
      const { data, error } = await supabase
        .from('task_assignments')
        .insert([{
          ...assignment,
          created_by: (await supabase.auth.getUser()).data.user?.id
        }])
        .select()
        .single();

      if (error) throw error;

      // Log activity
      await this.logActivity(assignment.task_id, 'assigned', `User assigned as ${assignment.assignment_type}`, {
        user_id: assignment.user_id,
        assignment_type: assignment.assignment_type
      });

      return data;

    } catch (error) {
      console.error('💥 GanttService.assignUserToTask error:', error);
      throw error;
    }
  }

  // =====================================================
  // UTILITY METHODS
  // =====================================================

  /**
   * Check for circular dependencies
   */
  private static async wouldCreateCircularDependency(predecessorId: string, successorId: string): Promise<boolean> {
    try {
      // Simple check: if successor is already a predecessor of predecessor (direct or indirect)
      const { data } = await supabase.rpc('check_circular_dependency', {
        predecessor_id: predecessorId,
        successor_id: successorId
      });

      return data || false;

    } catch (error) {
      console.warn('Could not check circular dependency, allowing creation:', error);
      return false;
    }
  }

  /**
   * Adjust task dates based on dependency
   */
  private static async adjustTaskDatesForDependency(dependency: TaskDependency): Promise<void> {
    try {
      if (dependency.dependency_type !== 'finish_to_start') return;

      // Get predecessor task
      const { data: predecessor } = await supabase
        .from('campaign_tasks')
        .select('end_date')
        .eq('id', dependency.predecessor_task_id)
        .single();

      // Get successor task
      const { data: successor } = await supabase
        .from('campaign_tasks')
        .select('start_date, end_date')
        .eq('id', dependency.successor_task_id)
        .single();

      if (!predecessor || !successor) return;

      const predecessorEndDate = new Date(predecessor.end_date);
      const successorStartDate = new Date(successor.start_date);
      const successorEndDate = new Date(successor.end_date);

      // Calculate new start date with lag
      const newStartDate = new Date(predecessorEndDate);
      newStartDate.setDate(newStartDate.getDate() + dependency.lag_days + 1);

      // Only adjust if the new start date is later than current
      if (newStartDate > successorStartDate) {
        const duration = successorEndDate.getTime() - successorStartDate.getTime();
        const newEndDate = new Date(newStartDate.getTime() + duration);

        await supabase
          .from('campaign_tasks')
          .update({
            start_date: newStartDate.toISOString().split('T')[0],
            end_date: newEndDate.toISOString().split('T')[0]
          })
          .eq('id', dependency.successor_task_id);

        console.log('📅 Adjusted task dates due to dependency');
      }

    } catch (error) {
      console.error('Error adjusting task dates:', error);
    }
  }

  /**
   * Update task progress based on validation steps
   */
  private static async updateTaskProgressFromValidation(taskId: string): Promise<void> {
    try {
      const { data: steps } = await supabase
        .from('task_validation_steps')
        .select('status, is_required')
        .eq('task_id', taskId);

      if (!steps || steps.length === 0) return;

      const requiredSteps = steps.filter(s => s.is_required);
      const completedRequiredSteps = requiredSteps.filter(s => s.status === 'completed');
      
      const progress = requiredSteps.length > 0 
        ? Math.round((completedRequiredSteps.length / requiredSteps.length) * 100)
        : 100;

      // Update task progress
      await supabase
        .from('campaign_tasks')
        .update({ progress_percentage: progress })
        .eq('id', taskId);

      // If all required steps completed, mark task as completed
      if (progress === 100) {
        await supabase
          .from('campaign_tasks')
          .update({ 
            status: 'completed',
            actual_end_date: new Date().toISOString().split('T')[0]
          })
          .eq('id', taskId);
      }

    } catch (error) {
      console.error('Error updating task progress:', error);
    }
  }

  /**
   * Log task activity
   */
  private static async logActivity(
    taskId: string, 
    activityType: TaskActivityLog['activity_type'], 
    description: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      await supabase
        .from('task_activity_log')
        .insert([{
          task_id: taskId,
          activity_type: activityType,
          description,
          new_values: metadata,
          created_by: (await supabase.auth.getUser()).data.user?.id
        }]);

    } catch (error) {
      console.warn('Could not log activity:', error);
    }
  }

  /**
   * Enhance task with UI properties
   */
  private static enhanceTaskForUI(task: any): EnhancedCampaignTask {
    return {
      ...task,
      // UI properties will be calculated by the Gantt component
      x: 0,
      width: 0,
      y: 0,
      height: 30, // Default height
      isDragging: false,
      isResizing: false
    };
  }

  // =====================================================
  // BULK OPERATIONS
  // =====================================================

  /**
   * Bulk update task dates (for drag operations)
   */
  static async bulkUpdateTaskDates(updates: Array<{ id: string; start_date: string; end_date: string }>): Promise<void> {
    try {
      console.log('📅 Bulk updating task dates:', updates.length, 'tasks');

      const promises = updates.map(update => 
        supabase
          .from('campaign_tasks')
          .update({
            start_date: update.start_date,
            end_date: update.end_date,
            updated_by: (supabase.auth.getUser()).data.user?.id
          })
          .eq('id', update.id)
      );

      await Promise.all(promises);
      console.log('✅ Bulk date updates completed');

    } catch (error) {
      console.error('💥 GanttService.bulkUpdateTaskDates error:', error);
      throw error;
    }
  }

  /**
   * Get critical path for campaign
   */
  static async getCriticalPath(campaignId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('campaign_critical_path')
        .select('path')
        .eq('campaign_id', campaignId)
        .eq('path_rank', 1)
        .single();

      if (error) throw error;
      return data?.path || [];

    } catch (error) {
      console.error('💥 GanttService.getCriticalPath error:', error);
      return [];
    }
  }
}

export default GanttService;
