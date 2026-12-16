import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";

import {
  getDeskStatus,
  getEmailWithDraft,
  getPreferences,
  listDrafts,
  listInboxEmails,
} from "./desk.functions";

export type InboxFilter = "principal" | "nao_lidos" | "todos";

export const deskStatusQuery = queryOptions({
  queryKey: ["desk-status"],
  queryFn: () => getDeskStatus(),
  staleTime: 60_000,
});

export const inboxQuery = (filter: InboxFilter, search: string) =>
  infiniteQueryOptions({
    queryKey: ["inbox", filter, search],
    queryFn: ({ pageParam }) => listInboxEmails({ data: { filter, search, pageToken: pageParam } }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextPageToken,
    staleTime: 30_000,
  });

export const emailQuery = (messageId: string) =>
  queryOptions({
    queryKey: ["email", messageId],
    queryFn: () => getEmailWithDraft({ data: { messageId } }),
    staleTime: 30_000,
  });

export const draftsQuery = queryOptions({
  queryKey: ["drafts"],
  queryFn: () => listDrafts(),
});

export const preferencesQuery = queryOptions({
  queryKey: ["preferences"],
  queryFn: () => getPreferences(),
});
