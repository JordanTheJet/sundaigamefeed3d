import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { FeedView } from './components/FeedView'
import { CreatorView } from './components/CreatorView'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<FeedView />} />
        <Route path="/create" element={<CreatorView />} />
        <Route path="/create/:forkId" element={<CreatorView />} />
        <Route path="/game/:gameId" element={<FeedView />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App
