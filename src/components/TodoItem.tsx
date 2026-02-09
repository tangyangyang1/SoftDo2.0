import { Check, Trash2, Clock, Pencil, FileText, X, ChevronLeft, ChevronRight, Pin } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import clsx from 'clsx'
import type { Todo } from '../App'
import { getTranslation } from '../i18n'
import type { Language, Translation } from '../i18n'

interface TodoItemProps {
  todo: Todo;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, text: string) => void;
  onUpdateDetails: (id: string, details: string) => void;
  onUpdateDue: (id: string, due: Date | null) => void;
  onPin?: (id: string) => void;
  language: Language;
}

interface TimeInfo {
  text: string;
  urgent: boolean;
  overdue: boolean;
  deadlineDate: string;
  secondsLeft?: number;
}

function formatTimeRemaining(dueTime: Date, t: Translation): TimeInfo {
  const now = new Date()
  const due = new Date(dueTime)
  const diff = due.getTime() - now.getTime()
  
  const deadlineDate = `${due.getFullYear()}/${due.getMonth() + 1}/${due.getDate()} ${due.getHours().toString().padStart(2, '0')}:${due.getMinutes().toString().padStart(2, '0')}`
  
  if (diff < 0) {
    const mins = Math.abs(Math.floor(diff / 60000))
    if (mins < 60) return { text: `deadline ${mins}m`, urgent: true, overdue: true, deadlineDate }
    const hours = Math.floor(mins / 60)
    if (hours < 24) return { text: `deadline ${hours}h`, urgent: true, overdue: true, deadlineDate }
    return { text: `deadline ${Math.floor(hours / 24)}d`, urgent: true, overdue: true, deadlineDate }
  }
  
  const seconds = Math.floor(diff / 1000)
  if (seconds < 60) return { text: `only ${seconds}s`, urgent: true, overdue: false, secondsLeft: seconds, deadlineDate }
  
  const mins = Math.floor(diff / 60000)
  if (mins < 60) return { text: `only ${mins}m`, urgent: mins < 30, overdue: false, deadlineDate }
  const hours = Math.floor(mins / 60)
  if (hours < 24) return { text: `only ${hours}h-${mins % 60}m`, urgent: hours < 2, overdue: false, deadlineDate }
  const days = Math.floor(hours / 24)
  const remainingHours = hours % 24
  return { text: `only ${days}d-${remainingHours}h`, urgent: false, overdue: false, deadlineDate }
}

export default function TodoItem({ todo, onToggle, onDelete, onRename, onUpdateDetails, onUpdateDue, onPin, language }: TodoItemProps) {
  const t = getTranslation(language)
  const [, setTick] = useState(0)
  const [isEditing, setIsEditing] = useState(false)
  const [editText, setEditText] = useState(todo.text)
  const [showContextMenu, setShowContextMenu] = useState(false)
  const [contextMenuPos, setContextMenuPos] = useState({ x: 0, y: 0 })
  const [showDetailsModal, setShowDetailsModal] = useState(false)
  const [detailsText, setDetailsText] = useState(todo.details || '')
  
  // Due Picker State
  const [showDueModal, setShowDueModal] = useState(false)
  const [selectedDate, setSelectedDate] = useState('')
  const [hour, setHour] = useState('12')
  const [minute, setMinute] = useState('00')
  const [calendarMonth, setCalendarMonth] = useState(new Date())

  
  const menuRef = useRef<HTMLDivElement>(null)
  const dueModalRef = useRef<HTMLDivElement>(null)
  
  // Initialize due picker state when opening
  const openDueModal = (e?: React.MouseEvent) => {
    e?.stopPropagation()
    if (todo.dueTime) {
      const d = new Date(todo.dueTime)
      setSelectedDate(formatDateLocal(d))
      setHour(d.getHours().toString().padStart(2, '0'))
      setMinute(d.getMinutes().toString().padStart(2, '0'))
      setCalendarMonth(new Date(d.getFullYear(), d.getMonth(), 1))
    } else {
      setSelectedDate('')
      setHour('12')
      setMinute('00')
      setCalendarMonth(new Date())
    }
    setShowDueModal(true)
    setShowContextMenu(false)
  }

  const handleSaveDue = () => {
    if (selectedDate) {
      const h = Math.min(23, Math.max(0, parseInt(hour) || 0))
      const m = Math.min(59, Math.max(0, parseInt(minute) || 0))
      const due = new Date(`${selectedDate}T${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`)
      onUpdateDue(todo.id, due)
    } else {
      onUpdateDue(todo.id, null)
    }
    setShowDueModal(false)
  }

  // Update every second if urgent
  useEffect(() => {
    if (!todo.dueTime) return
    const now = new Date()
    const diff = new Date(todo.dueTime).getTime() - now.getTime()
    if (diff > 0 && diff < 60000) {
        const interval = setInterval(() => setTick(t => t + 1), 1000)
        return () => clearInterval(interval)
    }
  }, [todo.dueTime])

  // Close context menu on click outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setShowContextMenu(false)
      }
    }
    if (showContextMenu) {
      document.addEventListener('mousedown', handleClickOutside)
      return () => document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showContextMenu])

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    setContextMenuPos({ x: e.clientX, y: e.clientY })
    setShowContextMenu(true)
  }

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showDueModal && dueModalRef.current && !dueModalRef.current.contains(event.target as Node)) {
        setShowDueModal(false)
      }
    }

    if (showDueModal) {
      document.addEventListener('mousedown', handleClickOutside)
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showDueModal])

  const handleSaveDetails = () => {
    onUpdateDetails(todo.id, detailsText)
    setShowDetailsModal(false)
  }

  const timeInfo = todo.dueTime ? formatTimeRemaining(new Date(todo.dueTime), t) : null

  // Calendar Helpers (adapted from TodoInput)
  const formatDateLocal = (d: Date) => {
    const year = d.getFullYear()
    const month = (d.getMonth() + 1).toString().padStart(2, '0')
    const day = d.getDate().toString().padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const getDaysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()
  const getFirstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay()
  
  const isPast = (day: number) => {
    const d = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day)
    const today = new Date(); today.setHours(0,0,0,0)
    return d < today
  }

  const renderCalendar = () => {
    const daysInMonth = getDaysInMonth(calendarMonth)
    const firstDay = getFirstDayOfMonth(calendarMonth)
    const days = []
    const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

    const headers = weekdays.map(w => (
      <div key={w} className="text-[10px] font-semibold text-neu-muted/40 text-center py-1">{w}</div>
    ))

    for (let i = 0; i < firstDay; i++) days.push(<div key={`empty-${i}`} />)

    for (let day = 1; day <= daysInMonth; day++) {
      const past = isPast(day)
      const selected = selectedDate === formatDateLocal(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day))
      const today = formatDateLocal(new Date()) === formatDateLocal(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day))
      
      days.push(
        <button
          key={day}
          type="button"
          disabled={past}
          onClick={() => setSelectedDate(formatDateLocal(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), day)))}
          className={clsx(
            "w-7 h-7 rounded-lg text-xs font-semibold transition-all duration-100 cursor-pointer",
            selected ? 'bg-violet-500 text-white shadow-md shadow-violet-500/30' :
            today ? 'bg-violet-100 text-violet-600' :
            past ? 'text-neu-muted/20 cursor-not-allowed' : 'text-neu-text/80 hover:bg-violet-50'
          )}
        >
          {day}
        </button>
      )
    }
    return { headers, days }
  }

  const { headers, days } = renderCalendar()
  
  return (
    <>
      <motion.div
        layout
        onContextMenu={handleContextMenu}
        className={clsx(
          'group flex items-center gap-2 p-1.5 backdrop-blur-sm border border-white/50 rounded-[18px] shadow-sm hover:shadow-md transition-all duration-300 relative overflow-hidden cursor-default',
          todo.completed && 'opacity-60 bg-white/40',
          !todo.completed && (todo.pinned ? 'bg-gradient-to-br from-violet-500/20 to-purple-600/20' : 'bg-white/60 hover:bg-white/80')
        )}
      >
        {/* Pin Button - Hidden, use context menu instead */}

        {/* Checkbox */}
        <motion.button
          layout={false}
          whileTap={{ scale: 0.95 }}
          onClick={() => onToggle(todo.id)}
          className="relative cursor-pointer flex-shrink-0 group/checkbox"
        >
          <motion.div
            layout
            className={clsx(
              "w-5 h-5 rounded-full flex items-center justify-center transition-all duration-300 border",
              todo.completed 
                ? 'border-violet-500 bg-gradient-to-br from-violet-500 to-purple-600 text-white shadow-[0_2px_6px_rgba(139,92,246,0.35)]' 
                : 'border-neu-muted/20 bg-white/50 backdrop-blur-md shadow-inner'
            )}
          >
            <motion.div
              initial={false}
              animate={{ scale: todo.completed ? 1 : 0, opacity: todo.completed ? 1 : 0 }}
            >
              <Check size={10} strokeWidth={3.5} className="drop-shadow-sm" />
            </motion.div>
          </motion.div>
        </motion.button>

        {/* Task Text & Due Time */}
        <div className="flex-1 min-w-0 overflow-hidden relative">
          {isEditing ? (
              <form 
                  onSubmit={(e) => { e.preventDefault(); if (editText.trim()) { onRename(todo.id, editText.trim()); setIsEditing(false); } }}
                  className="w-full"
              >
                   <input
                       type="text"
                       autoFocus
                       value={editText}
                       onChange={(e) => setEditText(e.target.value)}
                       onBlur={() => { if (editText.trim()) onRename(todo.id, editText.trim()); else setEditText(todo.text); setIsEditing(false); }}
                       className="w-full bg-transparent border-none outline-none text-xs font-medium text-neu-text p-0 m-0"
                   />
              </form>
           ) : (
               <motion.span 
                 animate={{ color: todo.completed ? 'rgba(99, 110, 114, 0.4)' : 'rgba(45, 52, 54, 1)' }}
                 className="block text-xs font-medium select-none truncate"
               >
                 {todo.text}
               </motion.span>
           )}
           
              <AnimatePresence>
                {timeInfo && !todo.completed && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}
                    className={clsx(
                      "flex items-center gap-2 mt-0.5 text-[10px] font-medium",
                      timeInfo.overdue ? 'text-red-500' : timeInfo.urgent ? 'text-amber-500' : 'text-neu-muted/50'
                    )}
                  >
                    <Clock size={9} />
                    <span>{timeInfo.text}</span>
                    {todo.details && (
                      <button 
                        onClick={() => { setDetailsText(todo.details || ''); setShowDetailsModal(true); }}
                        className="text-violet-500 hover:underline cursor-pointer"
                      >
                        （详情）
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
         </div>

         {/* Action Buttons (Hover) */}
         <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
           {!todo.completed && (
             <>
               <motion.button
                   whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
                   onClick={openDueModal}
                   className="w-6 h-6 rounded-lg flex items-center justify-center text-neu-muted/30 hover:text-violet-500 hover:bg-violet-50 transition-all cursor-pointer"
                   title={t.changeDue}
               >
                   <Clock size={12} />
               </motion.button>
               <motion.button
                   whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
                   onClick={() => { setEditText(todo.text); setIsEditing(true); }}
                   className="w-6 h-6 rounded-lg flex items-center justify-center text-neu-muted/30 hover:text-violet-500 hover:bg-violet-50 transition-all cursor-pointer"
                   title={t.rename}
               >
                   <Pencil size={12} />
               </motion.button>
             </>
           )}
           <motion.button
               whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
               onClick={() => onDelete(todo.id)}
               className="w-6 h-6 rounded-lg flex items-center justify-center text-neu-muted/30 hover:text-red-400 hover:bg-red-50 transition-all cursor-pointer"
               title={t.delete}
           >
               <Trash2 size={12} />
           </motion.button>
         </div>
      </motion.div>

      {/* Context Menu */}
      <AnimatePresence>
        {showContextMenu && (
          <motion.div
            ref={menuRef}
            initial={{ opacity: 0, scale: 0.9, y: -5 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: -5 }}
            style={{ top: Math.min(contextMenuPos.y, window.innerHeight - 100), left: Math.min(contextMenuPos.x, window.innerWidth - 80) }}
            className="fixed z-[100] bg-white/95 backdrop-blur-xl rounded-xl shadow-xl border border-gray-200/80 p-1 origin-top-left"
          >
            {/* Header to fill space */}
            <div className="px-3 py-1.5 mb-0.5">
               <p className="text-[9px] font-black text-violet-500/50 uppercase tracking-wider">{t.task}</p>
               <p className="text-[11px] font-bold text-neu-text truncate">{todo.text}</p>
            </div>
            <div className="h-px bg-gray-100/50 mx-2 mb-0.5" />
            
            {/* Pin/Unpin */}
            {!todo.completed && (
              <MenuButton 
                icon={<Pin size={11} fill={todo.pinned ? 'currentColor' : 'none'} />} 
                text={todo.pinned ? '取消置顶' : '置顶'} 
                onClick={() => { setShowContextMenu(false); onPin?.(todo.id); }}
              />
            )}
            <MenuButton icon={<FileText size={11} />} text={t.editDetails} onClick={() => { setShowContextMenu(false); setDetailsText(todo.details || ''); setShowDetailsModal(true); }} />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Due Date Modal */}
      <AnimatePresence>
        {showDueModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
            onClick={() => setShowDueModal(false)}
          >
            <motion.div
              ref={dueModalRef}
              initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[220px] bg-white rounded-xl shadow-xl border border-white/50 overflow-hidden"
            >
              <div className="p-2.5 space-y-1.5">
                <div className="flex items-center justify-between">
                   <h3 className="text-[10px] font-bold text-neu-text">{t.changeDue}</h3>
                   <button onClick={() => setShowDueModal(false)} className="text-neu-muted hover:text-neu-text p-0.5"><X size={12}/></button>
                </div>
                
                {/* Simplified Calendar adapted from TodoInput */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} className="p-1 hover:bg-violet-50 rounded-lg text-neu-muted"><ChevronLeft size={12}/></button>
                    <span className="text-[9px] font-bold">{calendarMonth.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}</span>
                    <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} className="p-1 hover:bg-violet-50 rounded-lg text-neu-muted"><ChevronRight size={12}/></button>
                  </div>
                  <div className="grid grid-cols-7 gap-y-0.5 justify-items-center">
                    {headers}
                    {days}
                  </div>
                </div>
                
                {/* Time picker */}
                <div className="flex items-center justify-center gap-1.5 pt-1.5 border-t border-gray-100">
                   <input type="text" maxLength={2} value={hour} onFocus={e => e.target.select()} onChange={e => setHour(e.target.value.replace(/\D/g,'').slice(0,2))} className="w-7 h-7 rounded-lg bg-gray-50 text-center text-[10px] font-bold text-violet-600 outline-none focus:bg-white border border-transparent focus:border-violet-200" />
                   <span className="font-bold text-gray-300 text-xs">:</span>
                   <input type="text" maxLength={2} value={minute} onFocus={e => e.target.select()} onChange={e => setMinute(e.target.value.replace(/\D/g,'').slice(0,2))} className="w-7 h-7 rounded-lg bg-gray-50 text-center text-[10px] font-bold text-violet-600 outline-none focus:bg-white border border-transparent focus:border-violet-200" />
                </div>
                
                <div className="grid grid-cols-2 gap-1.5">
                   <button onClick={() => { setSelectedDate(''); onUpdateDue(todo.id, null); setShowDueModal(false); }} className="py-1 text-[9px] font-bold text-red-500 bg-red-50 rounded-lg hover:bg-red-100 transition-colors">Clear</button>
                   <button onClick={handleSaveDue} className="py-1 text-[9px] font-bold text-white bg-violet-500 rounded-lg hover:bg-violet-600 shadow-lg shadow-violet-500/20 transition-colors">Save</button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Details Modal */}
      <AnimatePresence>
        {showDetailsModal && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-[110] flex items-center justify-center p-4"
            onClick={() => setShowDetailsModal(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[260px] bg-white rounded-xl shadow-xl border border-white/50 overflow-hidden"
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
                <h3 className="text-xs font-bold text-neu-text">{t.editDetails}</h3>
                <button onClick={() => setShowDetailsModal(false)} className="p-0.5 hover:bg-gray-100 rounded-full"><X size={14} /></button>
              </div>
              <div className="p-3 space-y-2">
                <div><p className="text-[9px] text-neu-muted mb-0.5 font-bold uppercase">{t.task}</p><p className="text-xs font-semibold">{todo.text}</p></div>
                <textarea autoFocus value={detailsText} onChange={(e) => setDetailsText(e.target.value)} placeholder={t.addDetails} className="w-full h-24 p-3 text-xs bg-gray-50 border-none rounded-lg resize-none outline-none focus:bg-white focus:ring-1 focus:ring-violet-100 transition-all" />
                <div className="flex gap-1.5">
                  <button onClick={() => setShowDetailsModal(false)} className="flex-1 py-1.5 text-xs font-bold text-neu-muted bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors">{t.cancel}</button>
                  <button onClick={handleSaveDetails} className="flex-1 py-1.5 text-xs font-bold text-white bg-violet-500 rounded-lg hover:bg-violet-600 shadow-lg shadow-violet-500/20 transition-colors">{t.save}</button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function MenuButton({ icon, text, onClick, color = "text-neu-text" }: { icon: React.ReactNode, text: string, onClick: () => void, color?: string }) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        "w-full px-3 py-1.5 text-left text-[10px] font-semibold hover:bg-violet-50 hover:text-violet-600 transition-all flex items-center gap-2 cursor-pointer",
        color
      )}
    >
      <span className="opacity-50 group-hover:opacity-100">{icon}</span>
      <span>{text}</span>
    </button>
  )
}
