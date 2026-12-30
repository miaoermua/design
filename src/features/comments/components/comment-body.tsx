import type { ReactNode } from 'react'
import type { CommentBlock, CommentInline } from '@/lib/api/domain/comment'

/**
 * 评论正文
 *
 * 只把 `parseCommentBody()` 产出的节点映射成元素，不接触 HTML 字符串：
 * 访客写的 `<script>` 到这里仍是一段文本。
 */
export function CommentBody({ blocks }: { blocks: CommentBlock[] }) {
  return <div className="comment__text">{renderBlocks(blocks)}</div>
}

function renderBlocks(blocks: CommentBlock[]): ReactNode {
  return blocks.map((block, index) => {
    switch (block.type) {
      case 'paragraph':
        return <p key={index}>{renderInlines(block.children)}</p>
      case 'code':
        return (
          <pre key={index}>
            <code>{block.value}</code>
          </pre>
        )
      case 'quote':
        return <blockquote key={index}>{renderBlocks(block.children)}</blockquote>
      case 'list': {
        const items = block.items.map((item, itemIndex) => (
          <li key={itemIndex}>{renderBlocks(item)}</li>
        ))
        return block.ordered ? (
          <ol key={index} start={block.start}>
            {items}
          </ol>
        ) : (
          <ul key={index}>{items}</ul>
        )
      }
    }
  })
}

function renderInlines(nodes: CommentInline[]): ReactNode {
  return nodes.map((node, index) => {
    switch (node.type) {
      case 'text':
        return node.value
      case 'code':
        return <code key={index}>{node.value}</code>
      case 'break':
        return <br key={index} />
      case 'link':
        return (
          <a key={index} href={node.href} target="_blank" rel="noreferrer noopener nofollow ugc">
            {renderInlines(node.children)}
          </a>
        )
      default: {
        const Tag = node.type
        return <Tag key={index}>{renderInlines(node.children)}</Tag>
      }
    }
  })
}
