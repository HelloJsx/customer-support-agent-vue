/** 围绕当前页返回分页页码窗口（0 起索引，最多 windowSize 个），工单/审批列表共用。 */
export function pageWindow(page: number, totalPages: number, windowSize = 5): number[] {
  if (totalPages <= 0) return []
  const half = Math.floor(windowSize / 2)
  const start = Math.max(0, Math.min(page - half, totalPages - windowSize))
  const end = Math.min(totalPages, start + windowSize)
  const pages: number[] = []
  for (let index = start; index < end; index += 1) pages.push(index)
  return pages
}
