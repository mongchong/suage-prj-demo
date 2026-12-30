import { Link } from 'react-router'

export function NotFoundPage() {
  return (
    <div className="notice">
      <p>없는 화면입니다.</p>
      <Link to="/">첫 화면으로</Link>
    </div>
  )
}
