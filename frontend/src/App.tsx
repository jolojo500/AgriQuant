import { BrowserRouter, Routes, Route, Link } from 'react-router-dom'
import Navbar from './components/Navbar'
import Landing from './pages/Landing'
import Globe from './pages/Globe'
import Stocks from './pages/Stocks'
import StockDetail from './pages/StockDetail'
import Model from './pages/Model'
//most of them not done yet but good to keep structure idea

// Any address that is not one of the pages below, instead of an empty screen
function NotFound() {
  return (
    <div className="mx-auto max-w-[1000px] px-8 py-12">
      <p className="font-mono text-[0.8rem] text-ink-muted">Nothing lives at this address.</p>
      <Link to="/" className="font-mono text-[0.8rem] text-accent no-underline">← Back to the start</Link>
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <main className="pt-14">
        <Routes>
          <Route path="/"              element={<Landing />} />
          <Route path="/globe"         element={<Globe />} />
          <Route path="/stocks"        element={<Stocks />} />
          <Route path="/stocks/:ticker" element={<StockDetail />} />
          <Route path="/model"         element={<Model />} />
          <Route path="*"              element={<NotFound />} />
        </Routes>
      </main>
    </BrowserRouter>
  )
}
