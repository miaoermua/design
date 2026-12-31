/** 路由参数解码；非法的百分号序列原样返回，不让一条坏链变成 500 */
export function decodeParam(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}
