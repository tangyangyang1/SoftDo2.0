import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, Minus, Pin, CircleCheck, Trash2, Bell, ArrowRight, Droplet, Sparkles, Power, Globe, History, Save } from 'lucide-react'
import TodoInput from './components/TodoInput'
import TodoList from './components/TodoList'
import { getTranslation } from './i18n'
import type { Language } from './i18n'

export interface Todo {
  id: string;
  text: string;
  completed: boolean;
  dueTime?: Date | null;
  details?: string;
  pinned?: boolean;
}

interface UpdateInfo {
  hasUpdate: boolean;
  latestVersion: string;
  releaseUrl: string;
  releaseNotes: string;
}

interface HistoryItem {
  timestamp: Date;
  todos: Todo[];
}

const STORAGE_KEY = 'softdo-todos'
const SKIP_VERSION_KEY = 'softdo-skip-version'
const OPACITY_KEY = 'softdo-opacity'
const VERSION = 'v1.6.3'
const LANGUAGE_KEY = 'softdo-language'
const HISTORY_KEY = 'softdo-history'

interface HistoryItem {
  timestamp: Date;
  todos: Todo[];
}

function App() {
  const [todos, setTodos] = useState<Todo[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        return parsed.map((t: Todo) => ({
          ...t,
          dueTime: t.dueTime ? new Date(t.dueTime) : null
        }))
      }
    } catch { /* Ignore parse errors */ }
    return []
  })
  
  const [opacity, setOpacity] = useState(() => {
    const saved = localStorage.getItem(OPACITY_KEY)
    return saved ? parseFloat(saved) : 1
  })
  
  const [isPinned, setIsPinned] = useState(false)
  const [showOpacityControl, setShowOpacityControl] = useState(false)
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null)
  const [showWelcome, setShowWelcome] = useState(false)
  const [showVersionToast, setShowVersionToast] = useState(false)
  const opacityRef = useRef<HTMLDivElement>(null)
  const [autoStart, setAutoStart] = useState(false)
  const [language, setLanguage] = useState<Language>(() => {
    const saved = localStorage.getItem(LANGUAGE_KEY)
    return (saved === 'zh' || saved === 'en') ? saved : 'zh'
  })
  const t = getTranslation(language)
  
  const [history, setHistory] = useState<HistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        return parsed.map((h: HistoryItem) => ({
          ...h,
          timestamp: new Date(h.timestamp)
        }))
      }
    } catch { /* Ignore parse errors */ }
    return []
  })
  const [showHistory, setShowHistory] = useState(false)
  const [showSaveToast, setShowSaveToast] = useState(false)
  const [showClearConfirm, setShowClearConfirm] = useState(false)
  
  // Resize logic
  const isResizing = useRef(false)
  const resizeDir = useRef<string>('')
  const startPos = useRef({ x: 0, y: 0 })
  const startBounds = useRef({ x: 0, y: 0, w: 0, h: 0 })

  const handleResizeStart = (e: React.MouseEvent, dir: string) => {
    e.preventDefault()
    isResizing.current = true
    resizeDir.current = dir
    startPos.current = { x: e.screenX, y: e.screenY }
    startBounds.current = { 
      x: window.screenX, 
      y: window.screenY, 
      w: window.outerWidth, 
      h: window.outerHeight 
    }
    
    document.body.style.cursor = dir === 'se' ? 'nwse-resize' : dir === 'sw' ? 'nesw-resize' : dir === 'e' ? 'ew-resize' : 'ns-resize'
    document.body.style.userSelect = 'none'
  }

  const handleResizeMove = useCallback((e: MouseEvent) => {
    if (!isResizing.current) return

    requestAnimationFrame(() => {
      const deltaX = e.screenX - startPos.current.x
      const deltaY = e.screenY - startPos.current.y
      const dir = resizeDir.current
      
      let newW = startBounds.current.w
      let newH = startBounds.current.h
      let newX = startBounds.current.x
      const newY = startBounds.current.y

      if (dir === 'se') {
        newW = Math.max(320, startBounds.current.w + deltaX)
        newH = Math.max(480, startBounds.current.h + deltaY)
      } else if (dir === 'sw') {
        const rawW = startBounds.current.w - deltaX
        if (rawW >= 320) {
            newW = rawW
            newX = startBounds.current.x + deltaX
        } else {
            newW = 320
            newX = startBounds.current.x + (startBounds.current.w - 320)
        }
        newH = Math.max(480, startBounds.current.h + deltaY)
      } else if (dir === 'e') {
        newW = Math.max(320, startBounds.current.w + deltaX)
      } else if (dir === 's') {
        newH = Math.max(480, startBounds.current.h + deltaY)
      }

      try {
        const { ipcRenderer } = require('electron')
        ipcRenderer.send('resize-window', { 
            width: newW, 
            height: newH,
            x: newX,
            y: newY
        })
      } catch { /* Not in Electron */ }
    })
  }, [])

  const handleResizeEnd = useCallback(() => {
    isResizing.current = false
    document.body.style.cursor = ''
    document.body.style.userSelect = ''
  }, [])

  useEffect(() => {
    document.addEventListener('mousemove', handleResizeMove)
    document.addEventListener('mouseup', handleResizeEnd)
    return () => {
      document.removeEventListener('mousemove', handleResizeMove)
      document.removeEventListener('mouseup', handleResizeEnd)
    }
  }, [handleResizeMove, handleResizeEnd])
  
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(todos))
  }, [todos])

  useEffect(() => {
    localStorage.setItem(OPACITY_KEY, opacity.toString())
  }, [opacity])

  // Click outside to close opacity control
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (opacityRef.current && !opacityRef.current.contains(event.target as Node)) {
        setShowOpacityControl(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Sync with main process for notifications
  useEffect(() => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ipcRenderer } = require('electron')
      ipcRenderer.send('update-notification-schedule', todos)
    } catch { /* Not in Electron */ }
  }, [todos])

  const closeApp = () => window.close()
  const minimizeApp = () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ipcRenderer } = require('electron');
      ipcRenderer.send('minimize-window'); // Uses minimize-to-tray if configured
    } catch { /* Not in Electron */ }
  }

  const togglePin = () => {
    setIsPinned(!isPinned);
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ipcRenderer } = require('electron');
      ipcRenderer.send('toggle-always-on-top', !isPinned);
    } catch { /* Not in Electron */ }
  }

  const handleUpdate = () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ipcRenderer } = require('electron');
      ipcRenderer.send('open-release-page');
    } catch { /* Not in Electron */ }
    setUpdateInfo(null);
  }

  const skipUpdate = () => {
    if (updateInfo) {
      localStorage.setItem(SKIP_VERSION_KEY, updateInfo.latestVersion);
      setUpdateInfo(null);
    }
  }

  const closeUpdate = () => setUpdateInfo(null)
  const closeWelcome = () => setShowWelcome(false)

  const restoreFromHistory = (item: HistoryItem) => {
    setTodos(item.todos)
    setShowHistory(false)
  }

  const deleteHistoryItem = (e: React.MouseEvent, item: HistoryItem) => {
    e.stopPropagation()
    const newHistory = history.filter(h => h.timestamp.toISOString() !== item.timestamp.toISOString())
    setHistory(newHistory)
    localStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory))
  }

  const clearAllHistory = () => {
    setHistory([])
    localStorage.removeItem(HISTORY_KEY)
  }

  const manualSave = () => {
    if (todos.length === 0) return
    const newEntry: HistoryItem = {
      timestamp: new Date(),
      todos: todos
    }
    setHistory(prev => {
      const newHistory = [newEntry, ...prev].slice(0, 100)
      localStorage.setItem(HISTORY_KEY, JSON.stringify(newHistory))
      return newHistory
    })
    setShowSaveToast(true)
    setTimeout(() => setShowSaveToast(false), 2000)
    console.log('[History] Manually saved at', new Date().toLocaleString())
  }

  const addTodo = (text: string, dueTime?: Date | null) => {
    setTodos(prev => {
      const newTodo = { id: crypto.randomUUID(), text, completed: false, dueTime }
      const pinnedTodos = prev.filter(t => t.pinned)
      const unpinnedTodos = prev.filter(t => !t.pinned)
      return [...pinnedTodos, newTodo, ...unpinnedTodos]
    })
  }

  const toggleTodo = (id: string) => {
    setTodos(prev => {
      const todo = prev.find(t => t.id === id)
      if (!todo) return prev
      const wasCompleted = todo.completed
      
      if (!wasCompleted) {
        const newTodos = prev.filter(t => t.id !== id)
        const completedTodos = newTodos.filter(t => t.completed)
        const uncompletedTodos = newTodos.filter(t => !t.completed)
        return [...uncompletedTodos, { ...todo, completed: true, pinned: false }, ...completedTodos]
      } else {
        const newTodos = prev.filter(t => t.id !== id)
        const completedTodos = newTodos.filter(t => t.completed)
        const uncompletedTodos = newTodos.filter(t => !t.completed)
        return [...uncompletedTodos, { ...todo, completed: false }, ...completedTodos]
      }
    })
  }

  const toggleTaskPin = (id: string) => {
    setTodos(prev => {
      const todo = prev.find(t => t.id === id)
      if (!todo) return prev
      const wasPinned = todo.pinned
      
      const newTodos = prev.filter(t => t.id !== id)
      const pinnedTodos = newTodos.filter(t => t.pinned)
      const unpinnedTodos = newTodos.filter(t => !t.pinned)
      
      if (!wasPinned) {
        return [{ ...todo, pinned: true }, ...pinnedTodos, ...unpinnedTodos]
      } else {
        return [...pinnedTodos.filter(t => t.id !== id), { ...todo, pinned: false }, ...unpinnedTodos]
      }
    })
  }

  const deleteTodo = (id: string) => {
    setTodos(prev => prev.filter(t => t.id !== id))
  }
  
  const renameTodo = (id: string, newText: string) => {
    setTodos(prev => prev.map(t => t.id === id ? { ...t, text: newText } : t))
  }

  const updateDetails = (id: string, details: string) => {
    setTodos(prev => prev.map(t => t.id === id ? { ...t, details } : t))
  }

  const reorderTodos = (fromIndex: number, toIndex: number) => {
    setTodos(prev => {
      const newTodos = [...prev]
      const [removed] = newTodos.splice(fromIndex, 1)
      newTodos.splice(toIndex, 0, removed)
      return newTodos
    })
  }

  const updateDue = (id: string, dueTime: Date | null) => {
    setTodos(prev => prev.map(t => t.id === id ? { ...t, dueTime } : t))
  }

  const clearAll = () => {
    setTodos([])
  }

  const toggleAutoStart = async () => {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { ipcRenderer } = require('electron');
      const newValue = await ipcRenderer.invoke('set-auto-launch', !autoStart);
      setAutoStart(newValue);
    } catch { /* Not in Electron */ }
  }

  return (
    <div className="h-screen w-screen p-4 bg-transparent flex flex-col">
      {/* Main Container */}
      <div 
        className="relative flex-1 w-full rounded-[28px] overflow-hidden flex flex-col border border-white/60 transition-colors duration-200 backdrop-blur-3xl"
        style={{ backgroundColor: `rgba(240, 238, 248, ${opacity})` }}
      >
        
        {/* Window Controls */}
        <div className="flex items-center justify-between px-5 py-4 app-drag-region relative z-50">
          <motion.div 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-3"
          >
            <motion.span
              animate={{ scale: [1, 1.1, 1] }}
              transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
              className="text-sm font-bold text-transparent bg-clip-text bg-gradient-to-r from-violet-400 to-purple-600 tracking-wide"
            >SoftDo</motion.span>

            <motion.p 
              key={todos.filter(t => !t.completed).length}
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-neu-muted text-xs font-medium tracking-wide"
            >
              {todos.filter(todo => !todo.completed).length} {t.remaining}
            </motion.p>

            <motion.button 
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                onClick={() => {
                   // Mock version check
                   try {
                     // eslint-disable-next-line @typescript-eslint/no-require-imports
                     const { ipcRenderer } = require('electron');
                      ipcRenderer.invoke('check-for-updates').then((result: UpdateInfo) => {
                        if (!result.hasUpdate) {
                            setShowVersionToast(true);
                            setTimeout(() => setShowVersionToast(false), 3000);
                        } else {
                            setUpdateInfo(result);
                        }
                     });
                   } catch {
                       setShowVersionToast(true);
                       setTimeout(() => setShowVersionToast(false), 3000);
                   }
                }}
                className="app-no-drag text-[10px] font-black text-transparent hover:text-transparent transition-colors cursor-pointer relative z-50 px-1" 
                title="Click to check for updates"
            >
              </motion.button>
          </motion.div>
          
          <div className="flex items-center gap-1 app-no-drag">
            {/* Opacity Control */}
            <div className="relative" ref={opacityRef}>
              <motion.button
                whileHover={{ scale: 1.15 }}
                whileTap={{ scale: 0.85 }}
                onClick={() => setShowOpacityControl(!showOpacityControl)}
                className={`w-5 h-5 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer ${
                  showOpacityControl ? 'bg-violet-500/20 text-violet-600' : 'hover:bg-black/5 text-neu-text/30'
                }`}
              >
                <Droplet size={12} fill={showOpacityControl ? 'currentColor' : 'none'} strokeWidth={3} />
              </motion.button>
              
              <AnimatePresence>
                {showOpacityControl && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 5, scale: 0.95 }}
                    className="absolute top-9 right-0 w-40 p-2.5 bg-white/98 backdrop-blur-2xl rounded-xl shadow-xl border border-gray-200/60 flex flex-col gap-2 items-center z-50 origin-top-right"
                  >
                    <div className="w-full flex justify-between text-[10px] text-neu-muted font-medium px-0.5">
                      <span>{t.opacity}</span>
                      <span>{Math.round(opacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.2"
                      max="1"
                      step="0.01"
                      value={opacity}
                      onChange={(e) => setOpacity(parseFloat(e.target.value))}
                      className="w-full h-1.5 bg-violet-100 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-violet-500 [&::-webkit-slider-thumb]:shadow-sm outline-none"
                    />
                    
                    {/* Divider */}
                    <div className="w-full h-px bg-gray-100" />
                    
                    {/* Auto Start Toggle */}
                    <button
                      onClick={toggleAutoStart}
                      className="w-full flex items-center justify-between px-1 py-1 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Power size={12} className={autoStart ? 'text-violet-600' : 'text-neu-muted/50'} />
                        <span className="text-[10px] font-medium text-neu-muted">{t.autoStart}</span>
                      </div>
                      <div className={`w-7 h-4 rounded-full transition-colors ${autoStart ? 'bg-violet-500' : 'bg-gray-200'} flex items-center px-0.5`}>
                        <motion.div 
                          animate={{ x: autoStart ? 12 : 0 }}
                          className="w-3 h-3 bg-white rounded-full shadow-sm"
                        />
                      </div>
                    </button>
                    
                    {/* Divider */}
                    <div className="w-full h-px bg-gray-100" />
                    
                    {/* Language Toggle */}
                    <button
                      onClick={() => {
                        const newLang = language === 'en' ? 'zh' : 'en'
                        setLanguage(newLang)
                        localStorage.setItem(LANGUAGE_KEY, newLang)
                      }}
                      className="w-full flex items-center justify-between px-1 py-1 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Globe size={12} className="text-neu-muted/50" />
                        <span className="text-[10px] font-medium text-neu-muted">{t.language}</span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px] font-medium">
                        <span className={language === 'en' ? 'text-violet-600' : 'text-neu-muted/40'}>EN</span>
                        <span className="text-neu-muted/30">/</span>
                        <span className={language === 'zh' ? 'text-violet-600' : 'text-neu-muted/40'}>中</span>
                      </div>
                    </button>
                    
                    {/* Divider */}
                    <div className="w-full h-px bg-gray-100" />
                    
                    {/* History Button */}
                    <button
                      onClick={() => {
                        setShowOpacityControl(false)
                        setShowHistory(true)
                      }}
                      className="w-full flex items-center justify-between px-1 py-1 rounded-lg hover:bg-violet-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <History size={12} className="text-neu-muted/50" />
                        <span className="text-[10px] font-medium text-neu-muted">{t.history}</span>
                      </div>
                      {history.length > 0 && (
                        <span className="px-1.5 py-0.5 bg-violet-100 text-violet-600 text-[10px] font-bold rounded-full">
                          {history.length}
                        </span>
                      )}
                    </button>

                    {/* Divider */}
                    <div className="w-full h-px bg-gray-100" />

                    {/* Clear All Button */}
                    <button
                      onClick={() => {
                        setShowOpacityControl(false)
                        setShowClearConfirm(true)
                      }}
                      className="w-full flex items-center justify-between px-1 py-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <Trash2 size={12} className="text-red-400" />
                        <span className="text-[10px] font-medium text-red-500">{t.clearAll}</span>
                      </div>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              onClick={manualSave}
              className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/5 text-neu-text/30 transition-all duration-300 cursor-pointer"
              title={t.save}
            >
              <Save size={12} strokeWidth={3} />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              onClick={togglePin}
              className={`w-5 h-5 rounded-full flex items-center justify-center transition-all duration-300 cursor-pointer ${
                isPinned ? 'bg-violet-500/20 text-violet-600' : 'hover:bg-black/5 text-neu-text/30'
              }`}
            >
              <Pin size={12} fill={isPinned ? 'currentColor' : 'none'} strokeWidth={3} />
            </motion.button>
            
            <motion.button
              whileHover={{ scale: 1.15 }}
              whileTap={{ scale: 0.85 }}
              onClick={minimizeApp}
              className="w-5 h-5 rounded-full flex items-center justify-center hover:bg-black/5 text-neu-text/30 transition-all duration-300 cursor-pointer"
            >
              <Minus size={12} strokeWidth={3} />
            </motion.button>
            
            <motion.button
              whileHover={{ scale: 1.15, backgroundColor: 'rgba(255,107,107,0.1)' }}
              whileTap={{ scale: 0.85 }}
              onClick={closeApp}
              className="w-5 h-5 rounded-full flex items-center justify-center hover:text-red-400 text-neu-text/30 transition-all duration-300 cursor-pointer"
            >
              <X size={12} strokeWidth={3} />
            </motion.button>
          </div>
        </div>

        {/* Welcome Notification */}
        <AnimatePresence>
          {showWelcome && !updateInfo && (
            <motion.div
              initial={{ height: 0, opacity: 0, marginBottom: 0 }}
              animate={{ height: 'auto', opacity: 1, marginBottom: 8 }}
              exit={{ height: 0, opacity: 0, marginBottom: 0 }}
              className="px-5 overflow-hidden flex-shrink-0 relative z-40"
            >
              <div className="bg-gradient-to-r from-violet-50 to-purple-50/80 rounded-xl p-3 flex items-start gap-3 border border-violet-100 shadow-sm relative overflow-hidden">
                 {/* Sparkle decoration */}
                <div className="absolute top-0 right-0 p-2 text-violet-200 opacity-20 transform translate-x-1/3 -translate-y-1/3">
                  <Sparkles size={80} strokeWidth={1} />
                </div>

                <div className="p-1.5 bg-gradient-to-br from-violet-500 to-purple-600 rounded-lg text-white mt-0.5 shadow-sm z-10">
                  <Sparkles size={14} />
                </div>
                <div className="flex-1 min-w-0 z-10">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-violet-900 tracking-tight">{t.welcome} {VERSION}!</span>
                    <button onClick={closeWelcome} className="text-violet-400 hover:text-violet-600 transition-colors p-0.5 hover:bg-violet-100/50 rounded-full">
                      <X size={12} />
                    </button>
                  </div>
                  <p className="text-[10px] text-violet-600/90 leading-relaxed font-medium">
                    {t.welcomeFeatures}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Update Notification */}
        <AnimatePresence>
          {updateInfo && (
            <motion.div
              initial={{ height: 0, opacity: 0, marginBottom: 0 }}
              animate={{ height: 'auto', opacity: 1, marginBottom: 8 }}
              exit={{ height: 0, opacity: 0, marginBottom: 0 }}
              className="px-5 overflow-hidden flex-shrink-0 relative z-40"
            >
              <div className="bg-violet-50/80 rounded-xl p-3 flex items-start gap-3 border border-violet-100 mb-2">
                <div className="p-1.5 bg-violet-100 rounded-lg text-violet-600 mt-0.5">
                  <Bell size={14} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-violet-900">{t.newVersion} {updateInfo.latestVersion}</span>
                    <button onClick={closeUpdate} className="text-violet-400 hover:text-violet-600 transition-colors">
                      <X size={12} />
                    </button>
                  </div>
                  <p className="text-[10px] text-violet-600/80 mb-2 leading-relaxed">
                    {t.updateAvailable}
                  </p>
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={handleUpdate}
                      className="flex-1 bg-violet-600 text-white text-[10px] font-medium py-1.5 rounded-lg hover:bg-violet-700 transition-colors flex items-center justify-center gap-1"
                    >
                      <span>{t.update}</span>
                      <ArrowRight size={10} />
                    </button>
                    <button 
                      onClick={skipUpdate}
                      className="px-3 bg-white text-violet-500 text-[10px] font-medium py-1.5 rounded-lg border border-violet-100 hover:bg-violet-50 transition-colors"
                    >
                      {t.skip}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-5 pb-5 relative z-30 [scrollbar-gutter:stable]">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-5"
          >
            {/* Input & List */}
            <div className="space-y-4">
              <TodoInput onAdd={addTodo} language={language} />
              
              <AnimatePresence mode="popLayout" initial={false}>
                {todos.length === 0 ? (
                  <motion.div
                    key="empty"
                    initial={{ opacity: 0, scale: 0.9, height: 0 }}
                    animate={{ opacity: 1, scale: 1, height: 'auto' }}
                    exit={{ opacity: 0, scale: 0.9, height: 0 }}
                    transition={{ duration: 0.3, type: "spring", bounce: 0 }}
                    className="text-center py-12 overflow-hidden"
                  >
                    <motion.div 
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.1 }}
                      className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-gradient-to-br from-violet-50 to-purple-50 flex items-center justify-center border border-violet-100/30"
                    >
                      <CircleCheck size={24} className="text-violet-400" />
                    </motion.div>
                    <motion.p 
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ delay: 0.15 }}
                      className="text-neu-muted/60 text-sm font-medium"
                    >
                      {t.allClear}
                    </motion.p>
                  </motion.div>
                ) : (
                  <motion.div
                    key="list"
                    layout
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.25, ease: "easeOut" }}
                    >
                      <TodoList 
                        todos={todos} 
                        onToggle={toggleTodo} 
                        onDelete={deleteTodo}
                        onRename={renameTodo}
                        onUpdateDetails={updateDetails}
                        onUpdateDue={updateDue}
                        onReorder={reorderTodos}
                        onPin={toggleTaskPin}
                        language={language}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </div>

        {/* Glow Resize Handle (Bottom-Right) */}
        {/* Resize Handles */}
        {/* Bottom Right */}
        <div 
          className="absolute bottom-0 right-0 w-8 h-8 flex items-end justify-end z-50 group app-no-drag cursor-nwse-resize"
          onMouseDown={(e) => handleResizeStart(e, 'se')}
        >
          <div 
            className="absolute bottom-0 right-0 w-full h-full rounded-tl-3xl transition-all duration-300 ease-out opacity-0 group-hover:opacity-100"
            style={{ 
              background: `radial-gradient(circle at bottom right, rgba(139, 92, 246, ${Math.max(0.4, opacity * 0.8)}) 0%, transparent 70%)` 
            }}
          />
        </div>

        {/* Bottom Left */}
        <div 
          className="absolute bottom-0 left-0 w-8 h-8 flex items-end justify-start z-50 group app-no-drag cursor-nesw-resize"
          onMouseDown={(e) => handleResizeStart(e, 'sw')}
        >
          <div 
            className="absolute bottom-0 left-0 w-full h-full rounded-tr-3xl transition-all duration-300 ease-out opacity-0 group-hover:opacity-100"
            style={{ 
              background: `radial-gradient(circle at bottom left, rgba(139, 92, 246, ${Math.max(0.4, opacity * 0.8)}) 0%, transparent 70%)` 
            }}
          />
        </div>

        {/* Right Side */}
        <div 
          className="absolute top-8 right-0 w-2 h-full -mt-8 z-50 group app-no-drag cursor-ew-resize"
          onMouseDown={(e) => handleResizeStart(e, 'e')}
        >
          <div 
            className="absolute top-0 right-0 w-full h-full transition-all duration-300 ease-out opacity-0 group-hover:opacity-100"
            style={{ 
              background: `radial-gradient(circle at right, rgba(139, 92, 246, ${Math.max(0.2, opacity * 0.4)}) 0%, transparent 40%)` 
            }}
          />
        </div>

        {/* Bottom */}
        <div 
          className="absolute bottom-0 left-8 right-8 h-2 z-50 group app-no-drag cursor-ns-resize -ml-8 -mr-8"
          onMouseDown={(e) => handleResizeStart(e, 's')}
        >
          <div 
            className="absolute bottom-0 left-0 w-full h-full transition-all duration-300 ease-out opacity-0 group-hover:opacity-100"
            style={{ 
              background: `radial-gradient(circle at bottom, rgba(139, 92, 246, ${Math.max(0.2, opacity * 0.4)}) 0%, transparent 40%)` 
            }}
          />
        </div>
        {/* Version Check Toast */}
        <AnimatePresence>
          {showVersionToast && (
            <motion.div
                initial={{ opacity: 0, x: 20, y: 0 }}
                animate={{ opacity: 1, x: 0, y: 0 }}
                exit={{ opacity: 0, x: 20, transition: { duration: 0.3 } }}
                className="absolute bottom-5 right-5 z-[60] flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-xl border border-violet-100/50 rounded-2xl shadow-xl shadow-violet-500/10 overflow-hidden"
            >
                {/* Progress Bar (Purple Line Reducing) */}
                <motion.div 
                    initial={{ width: '100%' }}
                    animate={{ width: '0%' }}
                    transition={{ duration: 3, ease: 'linear' }}
                    className="absolute bottom-0 left-0 h-[2px] bg-violet-500"
                />
                
                <div className="p-1.5 bg-green-50 rounded-full text-green-500">
                    <CircleCheck size={16} />
                </div>
                <div>
                   <h3 className="text-xs font-bold text-neu-text">{t.upToDate}</h3>
                   <p className="text-[10px] text-neu-muted">{t.latestVersion} {VERSION}</p>
                </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* History Modal */}
        <AnimatePresence>
          {showHistory && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
              onClick={() => setShowHistory(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-white/50 overflow-hidden"
              >
                <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-neu-text">{t.historyVersion}</h3>
                    {history.length > 0 && (
                      <motion.button
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={clearAllHistory}
                        className="flex-shrink-0 flex items-center gap-1 px-3 py-1 rounded-full bg-red-50 text-red-500 text-[10px] font-bold hover:bg-red-100 transition-colors cursor-pointer border border-red-100/50"
                      >
                        <Trash2 size={10} strokeWidth={2.5} />
                        <span>{t.clearAll}</span>
                      </motion.button>
                    )}
                  </div>
                  <button 
                    onClick={() => setShowHistory(false)}
                    className="p-1 hover:bg-gray-100 rounded-full"
                  >
                    <X size={16} />
                  </button>
                </div>
                
                <div className="max-h-[300px] overflow-y-auto p-3">
                  {history.length === 0 ? (
                    <div className="text-center py-8 text-neu-muted/50">
                      <p className="text-xs">{t.noHistory}</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {history.map((item, index) => (
                        <motion.button
                          key={item.timestamp.toISOString()}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: index * 0.05 }}
                          onClick={() => restoreFromHistory(item)}
                          className="w-full flex items-center justify-between p-3 bg-gray-50 hover:bg-violet-50 rounded-xl transition-colors group"
                        >
                          <div className="text-left">
                            <p className="text-xs font-semibold text-neu-text">
                              {item.timestamp.toLocaleDateString(language === 'zh' ? 'zh-CN' : 'en-US', { 
                                month: 'short', 
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </p>
                            <p className="text-[10px] text-neu-muted">
                              {item.todos.length} {item.todos.filter(t => !t.completed).length > 0 ? `(${item.todos.filter(t => !t.completed).length} ${t.remaining})` : t.allClear.split('!')[0]}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={(e) => deleteHistoryItem(e, item)}
                              className="p-2 text-red-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                              title={t.delete}
                            >
                              <Trash2 size={14} />
                            </motion.button>
                            <motion.button
                              whileHover={{ scale: 1.05 }}
                              whileTap={{ scale: 0.95 }}
                              onClick={(e) => { e.stopPropagation(); restoreFromHistory(item); }}
                              className="px-3 py-1.5 bg-violet-500 text-white text-[10px] font-bold rounded-lg"
                            >
                              {t.restore}
                            </motion.button>
                          </div>
                        </motion.button>
                      ))}
                    </div>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Clear Confirm Dialog */}
        <AnimatePresence>
          {showClearConfirm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[100] flex items-center justify-center p-4"
              onClick={() => setShowClearConfirm(false)}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 20 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[280px] bg-white rounded-3xl shadow-2xl border border-white/50 overflow-hidden"
              >
                <div className="p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                      <Trash2 size={20} className="text-red-500" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-neu-text">{t.confirmClear}</h3>
                      <p className="text-[11px] text-neu-muted mt-0.5 leading-relaxed">
                        {t.confirmClearMessage}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowClearConfirm(false)}
                      className="flex-1 py-2.5 text-xs font-bold text-neu-muted bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
                    >
                      {t.cancel}
                    </button>
                    <button
                      onClick={() => {
                        clearAll()
                        setShowClearConfirm(false)
                      }}
                      className="flex-1 py-2.5 text-xs font-bold text-white bg-red-500 rounded-xl hover:bg-red-600 shadow-lg shadow-red-500/20 transition-colors"
                    >
                      {t.confirm}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Save Toast */}
        <AnimatePresence>
          {showSaveToast && (
            <motion.div
              initial={{ opacity: 0, x: 20, y: 0 }}
              animate={{ opacity: 1, x: 0, y: 0 }}
              exit={{ opacity: 0, x: 20, transition: { duration: 0.3 } }}
              className="absolute bottom-5 right-5 z-[60] flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-xl border border-violet-100/50 rounded-2xl shadow-xl shadow-violet-500/10 overflow-hidden"
            >
              <motion.div 
                initial={{ width: '100%' }}
                animate={{ width: '0%' }}
                transition={{ duration: 2, ease: 'linear' }}
                className="absolute bottom-0 left-0 h-[2px] bg-green-500"
              />
              <div className="p-1.5 bg-green-50 rounded-full text-green-500">
                <CircleCheck size={16} />
              </div>
              <div>
                <h3 className="text-xs font-bold text-neu-text">{t.saved}</h3>
                <p className="text-[10px] text-neu-muted">{new Date().toLocaleTimeString(language === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </div>
  )
}

export default App
