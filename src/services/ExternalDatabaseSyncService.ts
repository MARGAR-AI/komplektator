/**
 * EXTERNAL DATABASE SYNC SERVICE
 * 
 * Syncs data from external Supabase project (vvrmzmjnlboaaybdghtt) to local project (idzvmfdtupncvpwtekdh):
 * - HR service providers → users
 * - Project planning → projects
 * - Assignments → project_team_members
 * - Service correspondence → service_correspondence
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { supabase as localSupabase } from '../supabase-config';

// External database configuration (HR & Projects)
// NOTE: In Expo/React Native, only variables prefixed with EXPO_PUBLIC_ are available in the app
const EXTERNAL_SUPABASE_URL = 
  process.env.EXPO_PUBLIC_EXTERNAL_SUPABASE_URL || 
  process.env.EXTERNAL_SUPABASE_URL || 
  'https://vvrmzmjnlboaaybdghtt.supabase.co';

const EXTERNAL_SUPABASE_KEY = 
  process.env.EXPO_PUBLIC_EXTERNAL_SUPABASE_ANON_KEY ||
  process.env.EXPO_PUBLIC_EXTERNAL_SUPABASE_SERVICE_KEY ||
  process.env.EXTERNAL_SUPABASE_SERVICE_KEY || 
  process.env.EXTERNAL_SUPABASE_ANON_KEY || 
  '';

console.log('🔑 External DB Config:');
console.log('   URL:', EXTERNAL_SUPABASE_URL);
console.log('   KEY exists:', !!EXTERNAL_SUPABASE_KEY);
console.log('   KEY length:', EXTERNAL_SUPABASE_KEY.length);

export class ExternalDatabaseSyncService {
  private externalClient: SupabaseClient | null = null;
  private localClient: SupabaseClient;

  constructor() {
    this.localClient = localSupabase;

    // Only initialize external client if key is available
    if (!EXTERNAL_SUPABASE_KEY) {
      console.warn('⚠️  External Supabase key not configured. Sync will be disabled.');
    } else {
      this.externalClient = createClient(EXTERNAL_SUPABASE_URL, EXTERNAL_SUPABASE_KEY);
      console.log('🔗 External Database Sync Service initialized');
      console.log(`   External: ${EXTERNAL_SUPABASE_URL}`);
    }
  }

  private ensureExternalClient(): SupabaseClient {
    if (!this.externalClient) {
      throw new Error('External database not configured. Please set EXTERNAL_SUPABASE_URL and EXTERNAL_SUPABASE_ANON_KEY in .env');
    }
    return this.externalClient;
  }

  /**
   * SYNC ALL: Run complete sync of all entities
   */
  async syncAll() {
    console.log('\n🔄 STARTING COMPLETE SYNC FROM EXTERNAL DATABASE...\n');

    const results = {
      users: await this.syncUsers(),
      serviceCorrespondence: await this.syncServiceCorrespondence(),
      projects: await this.syncProjects(),
      assignments: await this.syncAssignments(),
    };

    console.log('\n✅ COMPLETE SYNC FINISHED\n');
    console.log('📊 Summary:');
    console.log(`   Users: ${results.users.synced} synced (${results.users.created} created, ${results.users.updated} updated)`);
    console.log(`   Service Correspondence: ${results.serviceCorrespondence.synced} synced`);
    console.log(`   Projects: ${results.projects.synced} synced (${results.projects.created} created, ${results.projects.updated} updated)`);
    console.log(`   Assignments: ${results.assignments.synced} synced`);

    return results;
  }

  /**
   * SYNC USERS from hr_service_providers
   */
  async syncUsers() {
    const logId = await this.startSyncLog('users');
    console.log('👥 Syncing users from hr_service_providers...');

    try {
      const externalClient = this.ensureExternalClient();
      
      // Fetch all providers from external DB
      const { data: providers, error } = await externalClient
        .from('hr_service_providers')
        .select('*');

      if (error) {
        console.error('❌ Error fetching providers:', error);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
        return { synced: 0, created: 0, updated: 0, failed: 0 };
      }

      console.log(`   Found ${providers?.length || 0} providers in external DB`);

      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const provider of providers || []) {
        try {
          // Check if user exists in local DB by email or hr_provider_id
          const { data: existingUser } = await this.localClient
            .from('users')
            .select('*')
            .or(`email.eq.${provider.Email},hr_provider_id.eq.${provider.ID}`)
            .single();

          // Handle secondary_roles - could be string or array
          let secondaryRoles: string[] = [];
          if (provider.Secondary_Roles) {
            if (Array.isArray(provider.Secondary_Roles)) {
              secondaryRoles = provider.Secondary_Roles;
            } else if (typeof provider.Secondary_Roles === 'string') {
              secondaryRoles = provider.Secondary_Roles.split(',').map((r: string) => r.trim());
            }
          }

          const userData = {
            hr_provider_id: provider.ID,
            email: provider.Email,
            email_nfinite: provider.Email_nfinite,
            first_name: provider.First_Name,
            family_name: provider.Family_Name,
            main_role: provider.Main_Role,
            secondary_roles: secondaryRoles,
            team: provider.Team,
            status: provider.Status || 'Active',
            level: provider.Level,
            provider_type: provider.Provider_Type,
            last_synced_at: new Date().toISOString(),
            sync_status: 'synced',
          };

          if (existingUser) {
            // Update existing user
            const { error: updateError } = await this.localClient
              .from('users')
              .update(userData)
              .eq('id', existingUser.id);

            if (updateError) {
              console.error(`   ⚠️  Failed to update user ${provider.Email}:`, updateError);
              failed++;
            } else {
              updated++;
            }
          } else {
            // Check if user exists in auth.users by email
            // If not, we'll need to create via Supabase Auth API
            // For now, just insert into users table (assuming auth user exists or will be created on first login)
            const { error: insertError } = await this.localClient
              .from('users')
              .insert([userData]);

            if (insertError) {
              console.error(`   ⚠️  Failed to create user ${provider.Email}:`, insertError);
              failed++;
            } else {
              created++;
            }
          }
        } catch (err) {
          console.error(`   ❌ Error processing provider ${provider.ID}:`, err);
          failed++;
        }
      }

      await this.completeSyncLog(logId, 'completed', providers?.length || 0, created, updated, failed);
      console.log(`   ✅ Users sync complete: ${created} created, ${updated} updated, ${failed} failed\n`);

      return { synced: (providers?.length || 0) - failed, created, updated, failed };
    } catch (error) {
      console.error('❌ Fatal error in syncUsers:', error);
      await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
      return { synced: 0, created: 0, updated: 0, failed: 0 };
    }
  }

  /**
   * SYNC SERVICE CORRESPONDENCE
   */
  async syncServiceCorrespondence() {
    const logId = await this.startSyncLog('service_correspondence');
    console.log('🔧 Syncing service correspondence...');

    try {
      const externalClient = this.ensureExternalClient();
      
      const { data: services, error } = await externalClient
        .from('service_correspondence')
        .select('*');

      if (error) {
        console.error('❌ Error fetching service correspondence:', error);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
        return { synced: 0, created: 0, updated: 0 };
      }

      console.log(`   Found ${services?.length || 0} service mappings`);

      // Clear and re-insert (simpler than upsert for reference data)
      await this.localClient.from('service_correspondence').delete().neq('id', 0);

      const { error: insertError } = await this.localClient
        .from('service_correspondence')
        .insert(
          (services || []).map((s) => ({
            project_service: s.project_service,
            provider_role: s.provider_role,
            internal_service_name: s.internal_service_name,
            default_daily_capacity: s.default_daily_capacity,
            synced_from_external: true,
            last_synced_at: new Date().toISOString(),
          }))
        );

      if (insertError) {
        console.error('❌ Error inserting service correspondence:', insertError);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, insertError);
        return { synced: 0, created: 0, updated: 0 };
      }

      await this.completeSyncLog(logId, 'completed', services?.length || 0, services?.length || 0, 0, 0);
      console.log(`   ✅ Service correspondence synced: ${services?.length || 0} records\n`);

      return { synced: services?.length || 0, created: services?.length || 0, updated: 0 };
    } catch (error) {
      console.error('❌ Fatal error in syncServiceCorrespondence:', error);
      await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
      return { synced: 0, created: 0, updated: 0 };
    }
  }

  /**
   * SYNC PROJECTS from project_planning_sheet (GENAI service only)
   */
  async syncProjects() {
    const logId = await this.startSyncLog('projects');
    console.log('📋 Syncing GENAI projects from project_planning_sheet...');

    try {
      const externalClient = this.ensureExternalClient();
      
      // Fetch only GENAI projects
      const { data: projects, error } = await externalClient
        .from('project_planning_sheet')
        .select('*')
        .eq('Service', 'GENAI');

      if (error) {
        console.error('❌ Error fetching projects:', error);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
        return { synced: 0, created: 0, updated: 0, failed: 0 };
      }

      console.log(`   Found ${projects?.length || 0} GENAI projects`);

      let created = 0;
      let updated = 0;
      let failed = 0;

      for (const project of projects || []) {
        try {
          // Map PM and Assistant to local user IDs
          const pmUserId = await this.getUserIdByHrId(project.project_manager_id);
          const assistantUserId = await this.getUserIdByHrId(project.pm_assistant_id);

          const projectData = {
            id: project['Project ID'],
            client: project.Client,
            deal_id: project.DealID,
            project_name: project['Project Name'],
            batch: project.Batch,
            service: project.Service,
            qty: project.Qty,
            categories_of_modeling: project['Categories of Modeling'],
            percentage_of_allocated: project['% of allocated'],

            // Dates
            previsional_launch_date: project['Previsional launch date'],
            previsional_final_date: project['Previsional final date'],
            previsional_first_delivery_date: project['Previsional First delivery date'],
            r0_date: project['R0 Previsional Date'],
            feedback_r0_date: project['Feedback R0 Previsional Date'],
            r1_date: project['R1 Previsional Date'],
            feedback_r1_date: project['Feedback R1 Previsional Date'],
            r2_date: project['R2 Previsional Date'],
            feedback_r2_date: project['Feedback R2 Previsional Date'],
            r3_date: project['R3 Previsional Date'],
            feedback_r3_date: project['Feedback R3 Previsional Date'],
            r4_date: project['R4 Previsional Date'],
            feedback_r4_date: project['Feedback R4 Previsional Date'],
            rx_date: project['RX Previsional Date'],
            feedback_rx_date: project['Feedback RX Previsional Date'],
            duration: project.Duration,

            // Status
            external_status: project.Status,
            external_project_status: project.project_status || 'Coming',
            confidence_level: project.confidence_level || project['Confidence Level'],

            // PM info
            project_manager_name: project['Project Manager'],
            project_manager_email: project.project_manager_email,
            project_manager_id: project.project_manager_id,
            project_manager_user_id: pmUserId,

            pm_assistant_name: project['PM Assistant'],
            pm_assistant_email: project.pm_assistant_email,
            pm_assistant_id: project.pm_assistant_id,
            pm_assistant_user_id: assistantUserId,

            selected_providers: project.selected_providers,
            notified_people: project['Notified People'],

            // Sync
            synced_from_external: true,
            last_synced_at: new Date().toISOString(),
            external_last_modified: project['Last Modified'],
            external_change_reason: project['Change Reason'],

            comments: project.Comments,
          };

          // Upsert project
          const { error: upsertError } = await this.localClient
            .from('projects')
            .upsert([projectData], { onConflict: 'id' });

          if (upsertError) {
            console.error(`   ⚠️  Failed to upsert project ${project['Project ID']}:`, upsertError);
            failed++;
          } else {
            // Check if it was created or updated
            const { data: existing } = await this.localClient
              .from('projects')
              .select('created_at, updated_at')
              .eq('id', project['Project ID'])
              .single();

            if (existing && existing.created_at === existing.updated_at) {
              created++;
            } else {
              updated++;
            }
          }
        } catch (err) {
          console.error(`   ❌ Error processing project ${project['Project ID']}:`, err);
          failed++;
        }
      }

      await this.completeSyncLog(logId, 'completed', projects?.length || 0, created, updated, failed);
      console.log(`   ✅ Projects sync complete: ${created} created, ${updated} updated, ${failed} failed\n`);

      return { synced: (projects?.length || 0) - failed, created, updated, failed };
    } catch (error) {
      console.error('❌ Fatal error in syncProjects:', error);
      await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
      return { synced: 0, created: 0, updated: 0, failed: 0 };
    }
  }

  /**
   * SYNC ASSIGNMENTS from assignments table
   */
  async syncAssignments() {
    const logId = await this.startSyncLog('assignments');
    console.log('📌 Syncing assignments to project_team_members...');

    try {
      const externalClient = this.ensureExternalClient();
      
      // Fetch assignments for GENAI projects (get all, we'll filter in code if needed)
      const { data: assignments, error } = await externalClient
        .from('assignments')
        .select('*')
        .eq('service', 'GENAI');

      if (error) {
        console.error('❌ Error fetching assignments:', error);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
        return { synced: 0, created: 0, updated: 0 };
      }

      console.log(`   Found ${assignments?.length || 0} GENAI assignments`);

      // Filter out rejected/cancelled assignments
      const activeAssignments = (assignments || []).filter((a: any) => {
        const status = a.status?.toLowerCase() || '';
        return !status.includes('rejected') && !status.includes('cancelled');
      });

      console.log(`   Processing ${activeAssignments.length} active assignments (${assignments?.length || 0} total)`);

      let synced = 0;

      for (const assignment of activeAssignments) {
        try {
          // Get local user ID from provider_id
          const userId = await this.getUserIdByHrId(assignment.provider_id);

          if (!userId) {
            console.warn(`   ⚠️  No local user found for provider_id ${assignment.provider_id}, skipping assignment ${assignment.assignment_id}`);
            continue;
          }

          // Check if project exists locally
          const { data: projectExists } = await this.localClient
            .from('projects')
            .select('id')
            .eq('id', assignment.project_id)
            .single();

          if (!projectExists) {
            console.warn(`   ⚠️  Project ${assignment.project_id} not found locally, skipping assignment`);
            continue;
          }

          // Check if team member already exists
          const { data: existing } = await this.localClient
            .from('project_team_members')
            .select('*')
            .eq('external_assignment_id', assignment.id)
            .single();

          const teamMemberData = {
            project_id: assignment.project_id,
            user_id: userId,
            role: assignment.provider_role,
            external_assignment_id: assignment.id,
            external_assignment_ref: assignment.assignment_id,
            external_provider_id: assignment.provider_id,
            qty: assignment.qty,
            percentage_of_project: assignment.percentage_of_project,
            daily_capacity_required: assignment.daily_capacity_required,
            estimated_duration_days: assignment.estimated_duration_days,
            is_current: true, // Always true unless rejected/cancelled (already filtered out)
            assignment_source: 'synced_from_external',
            synced_from_external: true,
            last_synced_at: new Date().toISOString(),
          };

          if (existing) {
            // Update existing
            console.log(`   📝 Updating assignment ${assignment.assignment_id}...`);
            const { error: updateError } = await this.localClient
              .from('project_team_members')
              .update(teamMemberData)
              .eq('id', existing.id);
            
            if (updateError) {
              console.error(`   ❌ Update failed:`, updateError);
              throw updateError;
            }
            console.log(`   ✅ Updated assignment ${assignment.assignment_id}`);
          } else {
            // Insert new
            console.log(`   ➕ Inserting new assignment ${assignment.assignment_id} for project ${assignment.project_id}...`);
            console.log(`   User ID: ${userId}, Role: ${assignment.provider_role}, Qty: ${assignment.qty}`);
            
            const { data: inserted, error: insertError } = await this.localClient
              .from('project_team_members')
              .insert([teamMemberData])
              .select();
            
            if (insertError) {
              console.error(`   ❌ Insert failed:`, insertError);
              throw insertError;
            }
            console.log(`   ✅ Inserted assignment ${assignment.assignment_id}:`, inserted);
          }

          synced++;
        } catch (err) {
          console.error(`   ❌ Error processing assignment ${assignment.assignment_id}:`, err);
        }
      }

      await this.completeSyncLog(logId, 'completed', assignments?.length || 0, synced, 0, 0);
      console.log(`   ✅ Assignments sync complete: ${synced} synced\n`);

      return { synced, created: synced, updated: 0 };
    } catch (error) {
      console.error('❌ Fatal error in syncAssignments:', error);
      await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
      return { synced: 0, created: 0, updated: 0 };
    }
  }

  /**
   * HELPER: Get local user ID by external hr_provider_id
   */
  private async getUserIdByHrId(hrProviderId: number | null): Promise<string | null> {
    if (!hrProviderId) return null;

    try {
      const { data, error } = await this.localClient
        .from('users')
        .select('id')
        .eq('hr_provider_id', hrProviderId)
        .maybeSingle(); // Use maybeSingle instead of single to avoid errors when not found

      if (error) {
        console.error(`   ⚠️ Error looking up user with hr_provider_id ${hrProviderId}:`, error);
        return null;
      }

      if (data) {
        console.log(`   ✅ Found user ${data.id} for hr_provider_id ${hrProviderId}`);
      }

      return data?.id || null;
    } catch (err) {
      console.error(`   ❌ Exception in getUserIdByHrId for ${hrProviderId}:`, err);
      return null;
    }
  }

  /**
   * SYNC PRODUCTION WORKFLOW TASKS (GENAI only)
   */
  async syncProductionWorkflow() {
    const logId = await this.startSyncLog('production_flow_tasks');
    console.log('⚙️ Syncing GENAI production workflow tasks...');

    try {
      const externalClient = this.ensureExternalClient();
      
      // Fetch GENAI workflow tasks
      const { data: tasks, error } = await externalClient
        .from('production_flow_tasks')
        .select('*')
        .eq('type_of_service', 'GENAI');

      if (error) {
        console.error('❌ Error fetching production workflow:', error);
        await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
        return { synced: 0, created: 0, updated: 0 };
      }

      console.log(`   Found ${tasks?.length || 0} GENAI workflow tasks`);

      let created = 0;
      let updated = 0;

      for (const task of tasks || []) {
        try {
          // Check if task exists locally
          const { data: existing } = await this.localClient
            .from('production_flow_tasks')
            .select('id')
            .eq('id', task.id)
            .single();

          // Upsert the task
          const { error: upsertError } = await this.localClient
            .from('production_flow_tasks')
            .upsert({
              id: task.id,
              status: task.status,
              stage: task.stage,
              step: task.step,
              next_step: task.next_step,
              group_of_task: task.group_of_task,
              type_of_service: task.type_of_service,
              task: task.task,
              repeatable: task.repeatable,
              task_per: task.task_per,
              responsible: task.responsible,
              percent_of_repeatable: task.percent_of_repeatable,
              frequency_easy_workflow: task.frequency_easy_workflow,
              time_easy_workflow: task.time_easy_workflow,
              frequency_normal_workflow: task.frequency_normal_workflow,
              time_normal_workflow: task.time_normal_workflow,
              frequency_complicated_workflow: task.frequency_complicated_workflow,
              time_complicated_workflow: task.time_complicated_workflow,
              time_average_project: task.time_average_project,
              time_average_per_sku: task.time_average_per_sku,
              time_for_50_skus: task.time_for_50_skus,
              time_average_legacy: task.time_average_legacy,
              final_time_legacy: task.final_time_legacy,
              cost: task.cost,
              cost_per_min: task.cost_per_min,
              cost_per_task: task.cost_per_task,
              data_source: task.data_source,
              client_identifier: task.client_identifier,
            }, { onConflict: 'id' });

          if (upsertError) {
            console.error(`   ⚠️ Failed to upsert task ${task.id}:`, upsertError);
            continue;
          }

          if (existing) {
            updated++;
          } else {
            created++;
          }
        } catch (err) {
          console.error(`   ❌ Error processing task ${task.id}:`, err);
        }
      }

      const synced = created + updated;
      await this.completeSyncLog(logId, 'completed', tasks?.length || 0, synced, created, updated);
      console.log(`   ✅ Workflow sync complete: ${created} created, ${updated} updated\n`);

      return { synced, created, updated };
    } catch (error) {
      console.error('❌ Fatal error in syncProductionWorkflow:', error);
      await this.completeSyncLog(logId, 'failed', 0, 0, 0, 0, error);
      return { synced: 0, created: 0, updated: 0 };
    }
  }

  /**
   * HELPER: Start sync log
   */
  private async startSyncLog(syncType: string): Promise<string> {
    const { data, error } = await this.localClient
      .from('external_sync_log')
      .insert([
        {
          sync_type: syncType,
          sync_source: EXTERNAL_SUPABASE_URL,
          status: 'running',
          started_at: new Date().toISOString(),
        },
      ])
      .select('id')
      .single();

    if (error) {
      console.error('Failed to create sync log:', error);
      return '';
    }

    return data.id;
  }

  /**
   * HELPER: Complete sync log
   */
  private async completeSyncLog(
    logId: string,
    status: 'completed' | 'failed',
    recordsSynced: number,
    recordsCreated: number,
    recordsUpdated: number,
    recordsFailed: number,
    error?: any
  ) {
    if (!logId) return;

    await this.localClient
      .from('external_sync_log')
      .update({
        status,
        records_synced: recordsSynced,
        records_created: recordsCreated,
        records_updated: recordsUpdated,
        records_failed: recordsFailed,
        errors: error ? { message: error.message, details: error } : null,
        summary: `${status === 'completed' ? '✅' : '❌'} ${recordsSynced} records synced (${recordsCreated} created, ${recordsUpdated} updated, ${recordsFailed} failed)`,
        completed_at: new Date().toISOString(),
      })
      .eq('id', logId);
  }

  /**
   * Update assignment status in external database when project is launched
   */
  async updateProjectAssignmentStatus(projectId: string, newStatus: 'in_progress' | 'completed' | 'cancelled') {
    this.ensureExternalClient();

    try {
      console.log(`📤 Updating assignment status for project ${projectId} to ${newStatus}...`);

      const { data, error } = await this.externalClient
        .from('assignments')
        .update({ 
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('project_id', projectId)
        .eq('service', 'GENAI')
        .select();

      if (error) {
        console.error('❌ Error updating external assignments:', error);
        throw error;
      }

      console.log(`✅ Updated ${data?.length || 0} assignments in external database`);
      return { success: true, count: data?.length || 0 };
    } catch (error: any) {
      console.error('❌ Fatal error updating external assignments:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Auto-assign team members to workflow tasks based on roles
   * Called after project sync or when team members change
   */
  async autoAssignWorkflowTasks(projectId: string) {
    try {
      console.log(`🤖 Auto-assigning team members to workflow tasks for ${projectId}...`);

      // Get team members for this project
      const { data: teamMembers, error: teamError } = await this.localClient
        .from('project_team_members')
        .select('user_id, role')
        .eq('project_id', projectId)
        .eq('is_current', true);

      if (teamError) throw teamError;

      if (!teamMembers || teamMembers.length === 0) {
        console.log('⚠️ No team members found for auto-assignment');
        return { success: false, message: 'No team members' };
      }

      let totalAssigned = 0;

      // For each team member, assign to matching workflow tasks
      for (const member of teamMembers) {
        const { count } = await this.localClient
          .from('project_batch_planning')
          .update({
            assigned_user_id: member.user_id,
            notes: null, // Clear "need to assign" notes
          })
          .eq('project_id', projectId)
          .eq('responsible', member.role)
          .is('assigned_user_id', null) // Only update unassigned tasks
          .select('*', { count: 'exact', head: true });

        totalAssigned += count || 0;
        console.log(`   ✅ Assigned ${count || 0} tasks to ${member.role}`);
      }

      console.log(`✅ Auto-assignment complete: ${totalAssigned} tasks assigned`);
      return { success: true, assigned: totalAssigned };
    } catch (error: any) {
      console.error('❌ Auto-assignment error:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Transfer PM role - reassign all PM tasks from old PM to new PM
   */
  async transferProjectManager(projectId: string, newPmUserId: string) {
    try {
      console.log(`🔄 Transferring PM tasks to new PM for project ${projectId}...`);

      // Update project_team_members - deactivate old PM, add new PM
      await this.localClient
        .from('project_team_members')
        .update({ is_current: false })
        .eq('project_id', projectId)
        .eq('role', 'Project Manager');

      // Update all PM workflow tasks
      const { count } = await this.localClient
        .from('project_batch_planning')
        .update({ assigned_user_id: newPmUserId })
        .eq('project_id', projectId)
        .eq('responsible', 'Project Manager')
        .select('*', { count: 'exact', head: true });

      // Update project record
      await this.localClient
        .from('projects')
        .update({ project_manager_user_id: newPmUserId })
        .eq('id', projectId);

      console.log(`✅ Transferred ${count || 0} PM tasks to new PM`);
      return { success: true, tasksTransferred: count || 0 };
    } catch (error: any) {
      console.error('❌ PM transfer error:', error);
      return { success: false, error: error.message };
    }
  }
}

// Create instance only when needed (lazy initialization)
let _instance: ExternalDatabaseSyncService | null = null;

export const getExternalSyncService = (): ExternalDatabaseSyncService => {
  if (!_instance) {
    _instance = new ExternalDatabaseSyncService();
  }
  return _instance;
};

// For backward compatibility
export const externalSyncService = {
  get syncAll() { return getExternalSyncService().syncAll.bind(getExternalSyncService()); },
  get syncUsers() { return getExternalSyncService().syncUsers.bind(getExternalSyncService()); },
  get syncProjects() { return getExternalSyncService().syncProjects.bind(getExternalSyncService()); },
  get syncAssignments() { return getExternalSyncService().syncAssignments.bind(getExternalSyncService()); },
  get syncServiceCorrespondence() { return getExternalSyncService().syncServiceCorrespondence.bind(getExternalSyncService()); },
  get syncProductionWorkflow() { return getExternalSyncService().syncProductionWorkflow.bind(getExternalSyncService()); },
  get updateProjectAssignmentStatus() { return getExternalSyncService().updateProjectAssignmentStatus.bind(getExternalSyncService()); },
  get autoAssignWorkflowTasks() { return getExternalSyncService().autoAssignWorkflowTasks.bind(getExternalSyncService()); },
  get transferProjectManager() { return getExternalSyncService().transferProjectManager.bind(getExternalSyncService()); },
};

