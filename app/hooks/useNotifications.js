"use client";
import useSWR, { useSWRConfig } from "swr";
import axios from "../utils/axios";

const fetcher = ([url, params]) => axios.get(url, { params }).then((res) => res.data);

const isNotificationSwrKey = (key) =>
    key === "/api/notifications" || (Array.isArray(key) && key[0] === "/api/notifications");

const useNotifications = ({ page = 1, perPage = 10, filter = "all" } = {}) => {
    const { mutate: globalMutate } = useSWRConfig();

    const swrKey = ["/api/notifications", { page, per_page: perPage, filter }];

    const { data, error, isValidating, isLoading, mutate } = useSWR(swrKey, fetcher, {
        refreshInterval: 30000, // Polling setiap 30 detik
        revalidateOnFocus: true, // Re-fetch saat user balik buka tab
        refreshWhenHidden: false, // PAUSE polling kalau tab di-minimize / tidak aktif
        dedupingInterval: 5000,
    });

    const notifications = data?.data?.data || [];
    const unreadCount = data?.unread_count || 0;
    const totalCount = data?.total_count ?? data?.data?.total ?? notifications.length;
    const pagination = data?.data ? { ...data.data, data: undefined } : null;

    const revalidateAllNotificationCaches = () =>
        globalMutate(isNotificationSwrKey, undefined, { revalidate: true });

    // 1. Single Mark Read
    const markAsRead = async (id) => {
        try {
            await mutate(
                (currentData) => {
                    if (!currentData) return currentData;
                    const targetItem = currentData.data?.data?.find((item) => item.id === id);
                    const wasUnread = targetItem && !targetItem.read_at;
                    return {
                        ...currentData,
                        unread_count: wasUnread ? Math.max(0, (currentData.unread_count || 0) - 1) : currentData.unread_count,
                        data: {
                            ...currentData.data,
                            data:
                                filter === "unread"
                                    ? currentData.data.data.filter((item) => item.id !== id)
                                    : currentData.data.data.map((item) =>
                                          item.id === id ? { ...item, read_at: item.read_at || new Date().toISOString() } : item,
                                      ),
                        },
                    };
                },
                { revalidate: false },
            );

            await axios.post(`/api/notifications/${id}/mark-read`);
            await revalidateAllNotificationCaches();
        } catch {
            await revalidateAllNotificationCaches();
        }
    };

    // 2. Mark All Read
    const markAllAsRead = async () => {
        try {
            await mutate(
                (currentData) => {
                    if (!currentData) return currentData;
                    return {
                        ...currentData,
                        unread_count: 0,
                        data: {
                            ...currentData.data,
                            data:
                                filter === "unread"
                                    ? []
                                    : currentData.data.data.map((item) => ({
                                          ...item,
                                          read_at: item.read_at || new Date().toISOString(),
                                      })),
                        },
                    };
                },
                { revalidate: false },
            );

            await axios.post(`/api/notifications/mark-all-read`);
            await revalidateAllNotificationCaches();
        } catch {
            await revalidateAllNotificationCaches();
        }
    };

    // 3. Delete Single Notification
    const deleteNotification = async (id) => {
        try {
            await mutate(
                (currentData) => {
                    if (!currentData) return currentData;
                    const targetItem = currentData.data?.data?.find((item) => item.id === id);
                    const wasUnread = targetItem && !targetItem.read_at;
                    return {
                        ...currentData,
                        unread_count: wasUnread ? Math.max(0, (currentData.unread_count || 0) - 1) : currentData.unread_count,
                        total_count: Math.max(0, (currentData.total_count || 0) - 1),
                        data: {
                            ...currentData.data,
                            data: currentData.data.data.filter((item) => item.id !== id),
                        },
                    };
                },
                { revalidate: false },
            );

            await axios.delete(`/api/notifications/${id}`);
            await revalidateAllNotificationCaches();
        } catch {
            await revalidateAllNotificationCaches();
        }
    };

    // 4. Delete All Notifications (or only read notifications)
    const deleteAllNotifications = async ({ onlyRead = false } = {}) => {
        try {
            await axios.delete(`/api/notifications`, {
                params: onlyRead ? { only_read: 1 } : undefined,
            });
            await revalidateAllNotificationCaches();
        } catch {
            await revalidateAllNotificationCaches();
        }
    };

    return {
        notifications,
        unreadCount,
        totalCount,
        pagination,
        isValidating,
        isLoading,
        error: error?.response?.data?.errors || (error ? ["Something went wrong."] : null),
        mutate,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        deleteAllNotifications,
    };
};

export default useNotifications;
