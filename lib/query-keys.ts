export const queryKeys = {
  memos: (userId: string) => ['memos', userId] as const,
  buckets: (userId: string) => ['buckets', userId] as const,
  todos: (userId: string) => ['todos', userId] as const,
  profile: (userId: string) => ['profile', userId] as const,
};

export function coupleQueryKeys(userId: string) {
  return [
    queryKeys.memos(userId),
    queryKeys.buckets(userId),
    queryKeys.todos(userId),
    queryKeys.profile(userId),
  ];
}
