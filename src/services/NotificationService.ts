/**
 * NOTIFICATION SERVICE
 * 
 * Handles in-app notifications and email notifications
 * Integrates with Supabase notifications table
 */

import { supabase } from '../supabase-config';

export interface NotificationData {
  user_id: string;
  type: string;
  title: string;
  message: string;
  entity_type?: string;
  entity_id?: string;
  action_url?: string;
  action_label?: string;
}

export class NotificationService {
  /**
   * Create a new notification
   */
  async createNotification(data: NotificationData): Promise<{ success: boolean; error?: any }> {
    try {
      const { error } = await supabase
        .from('notifications')
        .insert([{
          ...data,
          is_read: false,
          email_sent: false,
          created_at: new Date().toISOString(),
        }]);

      if (error) throw error;

      console.log('✅ Notification created:', data.title);
      return { success: true };
    } catch (error: any) {
      console.error('❌ Failed to create notification:', error);
      return { success: false, error };
    }
  }

  /**
   * Notify user about new assignment
   */
  async notifyAssignment(userId: string, projectName: string, role: string, qty: number) {
    return this.createNotification({
      user_id: userId,
      type: 'assignment',
      title: '📌 New Assignment',
      message: `You've been assigned as ${role} to project "${projectName}" (${qty} items)`,
      action_url: '/workspace',
      action_label: 'View Assignment',
    });
  }

  /**
   * Notify creator about QC validation
   */
  async notifyQCValidation(creatorId: string, productName: string, approved: boolean) {
    return this.createNotification({
      user_id: creatorId,
      type: approved ? 'qc_approved' : 'qc_rejected',
      title: approved ? '✅ Quality Approved' : '↻ Revision Requested',
      message: approved 
        ? `"${productName}" passed quality check!`
        : `"${productName}" needs revision. Check comments for details.`,
      action_url: '/workspace',
      action_label: approved ? 'View Status' : 'View Comments',
    });
  }

  /**
   * Notify creator about artistic validation
   */
  async notifyArtisticValidation(creatorId: string, productName: string, approved: boolean) {
    return this.createNotification({
      user_id: creatorId,
      type: approved ? 'artistic_approved' : 'artistic_rejected',
      title: approved ? '🎨 Artistic Approved' : '🎨 Artistic Revision',
      message: approved 
        ? `"${productName}" passed artistic review!`
        : `"${productName}" needs artistic improvements.`,
      action_url: '/workspace',
      action_label: approved ? 'View Status' : 'View Feedback',
    });
  }

  /**
   * Notify PM about product ready for approval
   */
  async notifyPMApprovalNeeded(pmId: string, productName: string, projectName: string) {
    return this.createNotification({
      user_id: pmId,
      type: 'pm_approval_needed',
      title: '✅ Ready for Approval',
      message: `"${productName}" from "${projectName}" is ready for final approval`,
      action_url: '/pm-dashboard',
      action_label: 'Review Product',
    });
  }

  /**
   * Notify about payment status change
   */
  async notifyPaymentStatus(
    userId: string,
    amount: number,
    status: 'qc_validated' | 'pm_approved' | 'confirmed' | 'paid',
    productName: string
  ) {
    const statusMessages = {
      qc_validated: '⏳ Payment Request Created',
      pm_approved: '✅ Payment Approved by PM',
      confirmed: '✅ Payment Confirmed',
      paid: '💰 Payment Completed',
    };

    const messages = {
      qc_validated: `Payment request for $${amount} created for "${productName}"`,
      pm_approved: `Payment of $${amount} approved by Project Manager`,
      confirmed: `Payment of $${amount} confirmed by Payment Manager`,
      paid: `You've received $${amount} for "${productName}"!`,
    };

    return this.createNotification({
      user_id: userId,
      type: `payment_${status}`,
      title: statusMessages[status],
      message: messages[status],
      action_url: '/payments',
      action_label: status === 'paid' ? 'View Earnings' : 'View Payment',
    });
  }

  /**
   * Notify about new comment
   */
  async notifyNewComment(
    userId: string,
    commenterName: string,
    productName: string,
    commentPreview: string
  ) {
    return this.createNotification({
      user_id: userId,
      type: 'new_comment',
      title: '💬 New Comment',
      message: `${commenterName} commented on "${productName}": ${commentPreview.substring(0, 50)}...`,
      action_url: '/review',
      action_label: 'View Comment',
    });
  }

  /**
   * Notify about comment reply
   */
  async notifyCommentReply(
    userId: string,
    replierName: string,
    replyPreview: string
  ) {
    return this.createNotification({
      user_id: userId,
      type: 'comment_reply',
      title: '↩️ Comment Reply',
      message: `${replierName} replied: ${replyPreview.substring(0, 50)}...`,
      action_url: '/review',
      action_label: 'View Reply',
    });
  }

  /**
   * Notify PM about project launch success
   */
  async notifyProjectLaunched(projectId: string, projectName: string, teamMemberIds: string[]) {
    const notifications = teamMemberIds.map(userId => 
      this.createNotification({
        user_id: userId,
        type: 'project_launched',
        title: '🚀 Project Launched',
        message: `"${projectName}" is now live! Start working on your assignments.`,
        entity_type: 'project',
        entity_id: projectId,
        action_url: '/workspace',
        action_label: 'View Project',
      })
    );

    return Promise.all(notifications);
  }

  /**
   * Notify about item count mismatch
   */
  async notifyItemCountMismatch(pmId: string, projectName: string, expected: number, actual: number) {
    return this.createNotification({
      user_id: pmId,
      type: 'item_count_mismatch',
      title: '⚠️ Item Count Mismatch',
      message: `"${projectName}": Expected ${expected} items, but ${actual} uploaded`,
      action_url: '/project-setup',
      action_label: 'Review Items',
    });
  }

  /**
   * Get user's unread notifications
   */
  async getUnreadNotifications(userId: string) {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .eq('is_read', false)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return { notifications: data || [], count: data?.length || 0 };
    } catch (error: any) {
      console.error('❌ Failed to fetch notifications:', error);
      return { notifications: [], count: 0 };
    }
  }

  /**
   * Get all notifications for user (paginated)
   */
  async getNotifications(userId: string, limit: number = 50, offset: number = 0) {
    try {
      const { data, error, count } = await supabase
        .from('notifications')
        .select('*', { count: 'exact' })
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (error) throw error;

      return { notifications: data || [], total: count || 0 };
    } catch (error: any) {
      console.error('❌ Failed to fetch notifications:', error);
      return { notifications: [], total: 0 };
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq('id', notificationId);

      if (error) throw error;

      console.log('✅ Notification marked as read');
      return { success: true };
    } catch (error: any) {
      console.error('❌ Failed to mark notification as read:', error);
      return { success: false, error };
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(userId: string) {
    try {
      const { error } = await supabase
        .from('notifications')
        .update({
          is_read: true,
          read_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
        .eq('is_read', false);

      if (error) throw error;

      console.log('✅ All notifications marked as read');
      return { success: true };
    } catch (error: any) {
      console.error('❌ Failed to mark all as read:', error);
      return { success: false, error };
    }
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId: string) {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId);

      if (error) throw error;

      console.log('✅ Notification deleted');
      return { success: true };
    } catch (error: any) {
      console.error('❌ Failed to delete notification:', error);
      return { success: false, error };
    }
  }

  /**
   * Subscribe to real-time notifications
   */
  subscribeToNotifications(userId: string, callback: (notification: any) => void) {
    const subscription = supabase
      .channel('notifications')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          console.log('🔔 New notification received:', payload.new);
          callback(payload.new);
        }
      )
      .subscribe();

    return subscription;
  }

  /**
   * Send email notification (placeholder for email service integration)
   * In production, integrate with SendGrid, Mailgun, or Supabase Edge Functions
   */
  async sendEmailNotification(
    userEmail: string,
    subject: string,
    message: string,
    actionUrl?: string
  ) {
    console.log('📧 Email notification (stub):', {
      to: userEmail,
      subject,
      message,
      actionUrl,
    });

    // TODO: Integrate with email service
    // Example with SendGrid:
    // await sendgrid.send({
    //   to: userEmail,
    //   from: 'notifications@visualreviewer.com',
    //   subject,
    //   html: emailTemplate({ message, actionUrl }),
    // });

    return { success: true };
  }
}

// Singleton instance
export const notificationService = new NotificationService();

