import { api } from '@/services/apiClient';
import type { PageQueryParams, PaginatedEnvelope } from '@/types/api';
import type {
  AlertPriority,
  DeliveryStatus,
  EmailDelivery,
  EmailDeliveryDetail,
  NotificationCategory,
  NotificationCounts,
  NotificationItem,
  NotificationPollResult,
} from '@/types/domain';

export interface NotificationListParams extends PageQueryParams {
  unread?: boolean | 'true' | 'false' | '';
  category?: NotificationCategory | '';
  priority?: AlertPriority | '';
}

export interface NotificationListMeta {
  counts: NotificationCounts;
}

export interface BulkNotificationsPayload {
  action: 'read' | 'unread' | 'delete';
  all?: boolean;
  items?: Array<{ id: number }>;
}

export interface EmailDeliveryListParams extends PageQueryParams {
  status?: DeliveryStatus | '';
}

export interface EmailDeliveryListMeta {
  smtp_configured: boolean;
}

export const notificationService = {
  list(
    params?: NotificationListParams,
  ): Promise<PaginatedEnvelope<NotificationItem, NotificationListMeta>> {
    return api.getPaginated<NotificationItem, NotificationListMeta>('/notifications', params);
  },

  poll(after = 0): Promise<NotificationPollResult> {
    return api.get<NotificationPollResult>('/notifications/poll', { after });
  },

  setRead(notificationId: number, read: boolean): Promise<NotificationItem> {
    return api.put<NotificationItem>(`/notifications/${notificationId}`, { read });
  },

  remove(notificationId: number): Promise<{ deleted: number }> {
    return api.delete<{ deleted: number }>(`/notifications/${notificationId}`);
  },

  bulk(payload: BulkNotificationsPayload): Promise<{ changed: number }> {
    return api.post<{ changed: number }>('/notifications/bulk', payload);
  },

  listDeliveries(
    params?: EmailDeliveryListParams,
  ): Promise<PaginatedEnvelope<EmailDelivery, EmailDeliveryListMeta>> {
    return api.getPaginated<EmailDelivery, EmailDeliveryListMeta>(
      '/notifications/deliveries',
      params,
    );
  },

  getDeliveryDetail(notificationId: number): Promise<EmailDeliveryDetail> {
    return api.get<EmailDeliveryDetail>(`/notifications/deliveries/${notificationId}`);
  },

  retryDelivery(notificationId: number): Promise<EmailDelivery> {
    return api.post<EmailDelivery>(`/notifications/deliveries/${notificationId}/retry`, {});
  },
};
