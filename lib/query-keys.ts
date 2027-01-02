export const queryKeys = {
  memos: (userId: string) => ['memos', userId] as const,
  buckets: (userId: string) => ['buckets', userId] as const,
  todos: (userId: string) => ['todos', userId] as const,
  activeCouple: (userId: string | null) => ['activeCouple', userId] as const,
  coupleDate: (id: string) => ['coupleDate', id] as const,
  profile: (userId: string) => ['profile', userId] as const,
  invite: (userId: string) => ['invite', userId] as const,
  ddays: (userId: string) => ['ddays', userId] as const,
  calendar: (userId: string) => ['calendar', userId] as const,
  holidays: (years: number[]) => ['holidays', ...years] as const,
  birthdays: (userId: string) => ['birthdays', userId] as const,
  stories: (userId: string) => ['stories', userId] as const,
};

export function coupleQueryKeys(userId: string) {
  return [
    queryKeys.memos(userId),
    queryKeys.buckets(userId),
    queryKeys.todos(userId),
    queryKeys.profile(userId),
    queryKeys.ddays(userId),
    queryKeys.calendar(userId),
    queryKeys.birthdays(userId),
    queryKeys.stories(userId),
  ];
}
