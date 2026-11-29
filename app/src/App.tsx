import Practice from './pages/Practice'
import Browse from './pages/Browse'
import Stats from './pages/Stats'
import Focus from './pages/Focus'
import Mixed from './pages/Mixed'
import Hooks from './pages/Hooks'
import FocusLayer, { FocusPill } from './FocusLayer'
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import CoursePage from './pages/CoursePage'
import SetPage from './pages/SetPage'
import EditCards from './pages/EditCards'
import ImportPage from './pages/ImportPage'
import SearchPage from './pages/SearchPage'
import SettingsPage from './pages/SettingsPage'
import Review from './pages/Review'
import Learn from './pages/Learn'
import Flashcards from './pages/Flashcards'
import Quiz from './pages/Quiz'
import DiagramEditor from './pages/DiagramEditor'
import PracticeExam from './pages/PracticeExam'
import Feed from './pages/Feed'

const NAV = [
  { to: '/', label: 'Home', icon: '⌂' },
  { to: '/search', label: 'Search', icon: '⌕' },
  { to: '/stats', label: 'Stats', icon: '▥' },
  { to: '/hooks', label: 'Hooks', icon: '🪝' },
  { to: '/import', label: 'Import', icon: '⇪' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
]

const MODES: Record<string, string> = {
  '/study/review': '↻ Review', '/study/learn': '🧠 Learn', '/study/flashcards': '🃏 Flashcards',
  '/study/practice': '☑ Practice', '/study/browse': '☰ Browse', '/quiz': '✎ Quiz', '/exam': '🎯 Practice exam',
}
/** Says which study mode you're in. */
function ModeTitle() {
  const { pathname, search } = useLocation()
  let t = MODES[pathname]
  if (!t) return null
  const f = new URLSearchParams(search).get('filter')
  if (pathname === '/study/review' && f === 'tonight') t = '🌙 Before bed'
  else if (pathname === '/study/review' && f === 'exam') t = '🎯 Exam review'
  return <h1 className="mode-title">{t}</h1>
}

export default function App() {
  return (
    <HashRouter>
      <header className="topbar">
        <NavLink to="/" className="brand">
          Study Cards
        </NavLink>
        <FocusPill />
      </header>
      <main className="page">
        <FocusLayer />
        <ModeTitle />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/course/:id" element={<CoursePage />} />
          <Route path="/set/:id" element={<SetPage />} />
          <Route path="/set/:id/edit" element={<EditCards />} />
          <Route path="/import" element={<ImportPage />} />
          <Route path="/search" element={<SearchPage />} />
          <Route path="/stats" element={<Stats />} />
          <Route path="/focus" element={<Focus />} />
          <Route path="/mixed" element={<Mixed />} />
          <Route path="/hooks" element={<Hooks />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/study/review" element={<Review />} />
          <Route path="/study/learn" element={<Learn />} />
          <Route path="/study/flashcards" element={<Flashcards />} />
          <Route path="/study/practice" element={<Practice />} />
          <Route path="/study/browse" element={<Browse />} />
          <Route path="/study/feed" element={<Feed />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/exam" element={<PracticeExam />} />
          <Route path="/set/:id/diagram" element={<DiagramEditor />} />
          <Route path="/set/:id/diagram/:group" element={<DiagramEditor />} />
        </Routes>
      </main>
      <nav className="tabbar">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="tab">
            <span className="tab-icon" aria-hidden>
              {n.icon}
            </span>
            {n.label}
          </NavLink>
        ))}
      </nav>
    </HashRouter>
  )
}
