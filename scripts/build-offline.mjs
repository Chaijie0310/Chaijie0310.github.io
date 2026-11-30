/**
 * 生成可离线双击打开的静态站点（用于 05-网站源码.zip）。
 *
 * 做法：取 dist 里的 SSR 后的 HTML（内容已渲染好），
 *  - 去掉所有 <script>（前端路由在 file:// 下会白屏）
 *  - 把外链 CSS 内联成 <style>
 *  - 把绝对路径改成相对路径，页面链接改成 xxx.html
 * 输出到 build/offline/。
 */

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'docs', '.vitepress', 'dist')
const out = path.join(root, 'build', 'offline')

function walk(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) files.push(...walk(full))
    else files.push(full)
  }
  return files
}

/** 把站内绝对链接改成相对文件名 */
function rewriteLinks(html) {
  return html
    // 资源
    .replace(/(src|href)="\/assets\//g, '$1="assets/')
    .replace(/(src|href)="\/avatar\.svg"/g, '$1="avatar.svg"')
    .replace(/(src|href)="\/favicon\.svg"/g, '$1="favicon.svg"')
    .replace(/href="\/resume-chaijie\.pdf"/g, 'href="resume-chaijie.pdf"')
    // 首页与各页面
    .replace(/href="\/"/g, 'href="index.html"')
    .replace(/href="\/about"/g, 'href="about.html"')
    .replace(/href="\/resume"/g, 'href="resume.html"')
    .replace(/href="\/contact"/g, 'href="contact.html"')
    .replace(/href="\/projects\/"/g, 'href="projects/index.html"')
    .replace(/href="\/projects\/template"/g, 'href="projects/template.html"')
    .replace(/href="\/guide\/writing"/g, 'href="guide/writing.html"')
}

function inlineCss(html) {
  return html.replace(
    /<link rel="stylesheet" href="(assets\/[^"]+\.css)">/g,
    (_, cssPath) => {
      const file = path.join(out, cssPath)
      if (!fs.existsSync(file)) return ''
      const css = fs.readFileSync(file, 'utf8')
      return `<style>\n${css}\n</style>`
    },
  )
}

function stripScripts(html) {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '')
    .replace(/<link rel="modulepreload"[^>]*>/g, '')
}

function main() {
  if (!fs.existsSync(dist)) {
    console.error('缺少构建产物，请先 pnpm build')
    process.exit(1)
  }
  fs.rmSync(out, { recursive: true, force: true })
  fs.mkdirSync(out, { recursive: true })

  let pages = 0
  for (const file of walk(dist)) {
    const rel = path.relative(dist, file)
    const target = path.join(out, rel)
    fs.mkdirSync(path.dirname(target), { recursive: true })

    const isHtml = file.endsWith('.html')
    if (!isHtml) {
      fs.copyFileSync(file, target)
      continue
    }

    let html = fs.readFileSync(file, 'utf8')
    html = stripScripts(html)
    html = rewriteLinks(html)
    html = inlineCss(html)
    fs.writeFileSync(target, html, 'utf8')
    pages += 1
  }

  // 不需要 JS 了，删掉 assets 里的 js 减少体积
  const assetsDir = path.join(out, 'assets')
  let removed = 0
  for (const file of walk(assetsDir)) {
    if (file.endsWith('.js')) {
      fs.rmSync(file)
      removed += 1
    }
  }

  console.log(`offline build: ${pages} 个页面, 删除 ${removed} 个 js 文件 -> ${out}`)
}

main()
