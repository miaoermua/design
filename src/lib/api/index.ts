/**
 * 数据访问层公开入口
 *
 * 页面与 feature 只从这里取数据，不允许直接 import client/ 或 contracts/。
 * 依赖方向：页面 → feature → 本层 → 契约。
 */

export * from './domain/article'
export * from './domain/ai'
export * from './domain/comment'
export * from './domain/diary'
export * from './domain/disclosure'
export * from './domain/taxonomy'
export * from './domain/common'
export * from './domain/say'
export * from './domain/thinking'
export * from './domain/project'
export * from './domain/presence'

export * from './errors'

export { listArticles, listArticleIndex, getArticle } from './repositories/posts'
export {
  listDiaries,
  listDiariesByTopic,
  getDiary,
  getDiaryByNid,
  getLatestDiary,
  getNoteMiddleList,
  type LatestDiaryResult,
  NOTE_LATEST_SCAN_MAX_PAGES,
  NOTE_LATEST_SCAN_PAGE_SIZE,
} from './repositories/notes'
export {
  listCategories,
  listTags,
  getCategoryBySlug,
  listArticlesByTag,
} from './repositories/taxonomy'
export {
  getSiteIdentity,
  getTimeline,
  listFriendLinks,
  listExpiredFriendLinks,
  getFriendLinkApplicationCapability,
  applyForFriendLink,
} from './repositories/site'
export { getActivityRooms } from './repositories/activity'
export { searchArticles } from './repositories/search'
export { getArticleSummary, getArticleInsights } from './repositories/ai'
export {
  getCommentOptions,
  listComments,
  listThreadReplies,
  createGuestComment,
  replyToGuestComment,
  type CommentInput,
  type CommentOptions,
  type CommentSort,
  type ListCommentsOptions,
  type ThreadReplies,
} from './repositories/comments'
export { getPageBySlug, listPages, type PageContent, type PageSummary } from './repositories/pages'
export { listTopics, getTopicById, getTopicBySlug, type Topic } from './repositories/topics'
export {
  likeRecord,
  getSiteLikeCount,
  likeSite,
  getSubscribeCapability,
  subscribeEmail,
  type SubscribeCapability,
} from './repositories/interactions'
export { listSays } from './repositories/says'
export { getThinking, likeThinking, listThinking } from './repositories/thinking'
export { listProjects } from './repositories/projects'

export { API_VERSION, getSiteTimezone, getSiteUrl, isApiConfigured } from './config'
