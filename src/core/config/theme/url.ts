/**
 * 主题配置里 http(s) 地址的通用校验。
 *
 * 单独一个文件是为了让 `parser.ts` 与 `subscribe.ts` 都能用它而不形成
 * 循环依赖（`parser.ts` 要 import `subscribe.ts` 的 `parseSubscribe`）。
 * `parser.ts` 仍然 re-export 这个名字，既有导入点无需改动。
 */

/**
 * 只接受 http(s) 绝对地址。
 *
 * `javascript:`、`data:`、协议相对 `//host` 一律拒绝——后者会继承当前协议，
 * 在多域名部署下可能指向预期之外的主机。
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed) return null
  try {
    const url = new URL(trimmed)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    // 明确排除无协议相对地址（new URL 在有 base 时才成立，这里没有 base）
    if (!/^https?:\/\//i.test(trimmed)) return null
    return url.toString()
  } catch {
    return null
  }
}
