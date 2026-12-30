// 빌드 결과물에 서버용 키가 섞여 있지 않은지 확인한다.
// - sb_secret_ 로 시작하는 실제 키 값 (라이브러리 안의 접두어 문자열 "sb_secret_" 자체는 괜찮다)
// - role이 service_role인 예전 JWT 키
// - 환경 변수 SUPABASE_SECRET_KEY가 있으면 그 값 자체
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const found = []
const secret = process.env.SUPABASE_SECRET_KEY

function jwtRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    return payload.role
  } catch {
    return undefined
  }
}

function check(path) {
  const text = readFileSync(path, 'utf8')
  for (const m of text.matchAll(/sb_secret_[A-Za-z0-9_-]{8,}/g)) found.push(`${path}: ${m[0].slice(0, 14)}…`)
  for (const m of text.matchAll(/eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)) {
    if (jwtRole(m[0]) === 'service_role') found.push(`${path}: service_role JWT`)
  }
  if (secret && text.includes(secret)) found.push(`${path}: SUPABASE_SECRET_KEY 값`)
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else check(path)
  }
}

walk('dist')
if (found.length) {
  console.error('빌드 결과물에 서버용 키가 있습니다:\n' + found.join('\n'))
  process.exit(1)
}
console.log('dist 확인: 서버용 키(sb_secret_ 값, service_role JWT) 없음')
