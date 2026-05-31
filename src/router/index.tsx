import { createBrowserRouter } from 'react-router-dom'
import AppLayout from '../components/layout/AppLayout'
import { ProtectedRoute } from '../components/auth/ProtectedRoute'
import Home from '../pages/Home'
import Projects from '../pages/Projects'
import DailyLogs from '../pages/DailyLogs'
import Rapports from '../pages/Rapports'
import Login from '../pages/Login'

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <Login />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute>
        <AppLayout />
      </ProtectedRoute>
    ),
    children: [
      { index: true, element: <Home /> },
      { path: 'projets', element: <Projects /> },
      { path: 'daily-logs', element: <DailyLogs /> },
      { path: 'rapports', element: <Rapports /> },
    ],
  },
])
