import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import TopBar from './TopBar'
import { PomodoroWidget } from '../pomodoro/PomodoroWidget'

function AppLayout() {
  return (
    <div className="flex min-h-screen bg-bg text-text">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 px-10 py-9">
          <Outlet />
        </main>
      </div>
      <PomodoroWidget />
    </div>
  )
}

export default AppLayout
