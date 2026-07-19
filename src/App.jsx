import React, { createContext, useContext, useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Home, Calendar as CalendarIcon, Target, Settings, Moon, Sun, Plus, 
  CheckCircle2, Circle, Edit2, Trash2, X, User as UserIcon, LogOut,
  Flag, CalendarDays, Clock, Filter, Bell, ChevronRight, ChevronLeft
} from 'lucide-react';
import { 
  onAuthStateChanged, createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, signOut, deleteUser, updateProfile
} from 'firebase/auth';
import { 
  collection, addDoc, updateDoc, deleteDoc, doc, 
  onSnapshot, query, where 
} from 'firebase/firestore';
import { auth, db } from './firebase';

// ==========================================
// 1. Contexts (Theme, Settings, Auth, Data)
// ==========================================

const ThemeContext = createContext();
const useTheme = () => useContext(ThemeContext);

const ThemeProvider = ({ children }) => {
  const [isDarkMode, setIsDarkMode] = useState(() => {
    return localStorage.getItem('darkMode') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('darkMode', isDarkMode);
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const toggleDarkMode = () => setIsDarkMode(prev => !prev);

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleDarkMode }}>
      {children}
    </ThemeContext.Provider>
  );
};

const SettingsContext = createContext();
const useSettings = () => useContext(SettingsContext);

const SettingsProvider = ({ children }) => {
  const [hideCompleted, setHideCompleted] = useState(() => {
    return localStorage.getItem('hideCompleted') === 'true';
  });

  useEffect(() => {
    localStorage.setItem('hideCompleted', hideCompleted);
  }, [hideCompleted]);

  const toggleHideCompleted = () => setHideCompleted(prev => !prev);

  return (
    <SettingsContext.Provider value={{ hideCompleted, toggleHideCompleted }}>
      {children}
    </SettingsContext.Provider>
  );
};

const AuthContext = createContext();
const useAuth = () => useContext(AuthContext);

const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const removeAccount = async () => {
    if (currentUser) {
      try {
        await deleteUser(currentUser);
      } catch (error) {
        console.error("Account deletion error:", error);
        alert("שגיאה במחיקת החשבון. אנא התנתק והתחבר מחדש ואז נסה שוב.");
      }
    }
  };

  const updateUserDisplayName = async (name) => {
    if (currentUser) {
      await updateProfile(currentUser, { displayName: name });
      setCurrentUser({ ...currentUser, displayName: name });
    }
  };

  return (
    <AuthContext.Provider value={{ currentUser, removeAccount, updateUserDisplayName }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

const TasksContext = createContext();
const useTasks = () => useContext(TasksContext);

const TasksProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('add');
  const [editingTask, setEditingTask] = useState(null);

  useEffect(() => {
    if (!currentUser) return;
    const q = query(collection(db, 'tasks'), where('userId', '==', currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedTasks = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      fetchedTasks.sort((a, b) => new Date(`${a.date}T${a.time}`) - new Date(`${b.date}T${b.time}`));
      setTasks(fetchedTasks);
    });
    return unsubscribe;
  }, [currentUser]);

  useEffect(() => {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
    const interval = setInterval(() => {
      const now = new Date();
      tasks.forEach(async (task) => {
        if (task.done || task.notified) return;
        const taskDateTime = new Date(`${task.date}T${task.time}`);
        const reminderMinutes = parseInt(task.reminderOffset || '0');
        const notificationTime = new Date(taskDateTime.getTime() - reminderMinutes * 60000);

        if (now >= notificationTime && now < taskDateTime && Notification.permission === 'granted') {
          new Notification('תזכורת למשימה!', { body: task.title, icon: '/vite.svg' });
          await updateDoc(doc(db, 'tasks', task.id), { notified: true });
        }
      });
    }, 60000);
    return () => clearInterval(interval);
  }, [tasks]);

  const openModal = (mode = 'add', task = null) => {
    setModalMode(mode);
    setEditingTask(task);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingTask(null);
  };

  const addTask = async (taskData) => {
    if (!currentUser) return;
    await addDoc(collection(db, 'tasks'), { ...taskData, done: false, notified: false, userId: currentUser.uid });
  };

  const editTask = async (id, updatedData) => {
    await updateDoc(doc(db, 'tasks', id), { ...updatedData, notified: false }); 
  };

  const toggleTask = async (id, currentStatus) => {
    await updateDoc(doc(db, 'tasks', id), { done: !currentStatus });
  };

  const deleteTask = async (id) => {
    await deleteDoc(doc(db, 'tasks', id));
  };

  return (
    <TasksContext.Provider value={{
      tasks, isModalOpen, modalMode, editingTask,
      openModal, closeModal, addTask, editTask, toggleTask, deleteTask
    }}>
      {children}
    </TasksContext.Provider>
  );
};

const GoalsContext = createContext();
const useGoals = () => useContext(GoalsContext);

const GoalsProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const [goals, setGoals] = useState([]);
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [goalModalMode, setGoalModalMode] = useState('add');
  const [editingGoal, setEditingGoal] = useState(null);

  useEffect(() => {
    if (!currentUser) return;
    const q = query(collection(db, 'goals'), where('userId', '==', currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedGoals = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      fetchedGoals.sort((a, b) => new Date(a.date) - new Date(b.date));
      setGoals(fetchedGoals);
    });
    return unsubscribe;
  }, [currentUser]);

  const openGoalModal = (mode = 'add', goal = null) => {
    setGoalModalMode(mode);
    setEditingGoal(goal);
    setIsGoalModalOpen(true);
  };

  const closeGoalModal = () => {
    setIsGoalModalOpen(false);
    setEditingGoal(null);
  };

  const addGoal = async (goalData) => {
    if (!currentUser) return;
    await addDoc(collection(db, 'goals'), { ...goalData, done: false, userId: currentUser.uid });
  };

  const editGoal = async (id, updatedData) => {
    await updateDoc(doc(db, 'goals', id), updatedData);
  };

  const toggleGoal = async (id, currentStatus) => {
    await updateDoc(doc(db, 'goals', id), { done: !currentStatus });
  };

  const deleteGoal = async (id) => {
    await deleteDoc(doc(db, 'goals', id));
  };

  return (
    <GoalsContext.Provider value={{
      goals, isGoalModalOpen, goalModalMode, editingGoal,
      openGoalModal, closeGoalModal, addGoal, editGoal, toggleGoal, deleteGoal
    }}>
      {children}
    </GoalsContext.Provider>
  );
};

// ==========================================
// 2. UI Components & Modals
// ==========================================

const AuthComponent = () => {
  const { updateUserDisplayName } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [isLogin, setIsLogin] = useState(true);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
      } else {
        const userCred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(userCred.user, { displayName: name });
        window.location.reload(); 
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-full p-6 bg-[#f8f9fc] dark:bg-slate-950 transition-colors">
      <div className="w-full max-w-sm bg-white dark:bg-slate-900 p-8 rounded-[32px] shadow-lg border border-slate-100 dark:border-slate-800">
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 bg-[#5b32f6] rounded-2xl flex items-center justify-center shadow-lg shadow-[#5b32f6]/30">
            <CheckCircle2 size={32} className="text-white" />
          </div>
        </div>
        <h2 className="text-2xl font-black text-slate-800 dark:text-white mb-2 text-center">
          {isLogin ? 'ברוך שובך!' : 'יצירת חשבון'}
        </h2>
        <p className="text-sm text-slate-400 dark:text-slate-500 text-center mb-8 font-medium">
          {isLogin ? 'התחבר כדי להמשיך לנהל את המשימות' : 'הצטרף אלינו והתחל לארגן את חייך'}
        </p>

        {error && <p className="text-red-500 text-sm mb-4 text-center bg-red-50 dark:bg-red-500/10 p-3 rounded-xl">{error}</p>}
        
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {!isLogin && (
            <input type="text" placeholder="שם מלא / כינוי" value={name} onChange={(e) => setName(e.target.value)} required 
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
          )}
          <input type="email" placeholder="אימייל" value={email} onChange={(e) => setEmail(e.target.value)} required 
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
          <input type="password" placeholder="סיסמה" value={password} onChange={(e) => setPassword(e.target.value)} required 
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
          
          <button type="submit" disabled={isLoading} className="w-full bg-[#5b32f6] text-white font-bold text-lg py-3.5 rounded-2xl mt-2 active:scale-95 transition-all shadow-md hover:shadow-[#5b32f6]/30 disabled:opacity-70">
            {isLoading ? 'טוען...' : (isLogin ? 'כניסה' : 'הרשמה')}
          </button>
        </form>
        <button onClick={() => { setIsLogin(!isLogin); setError(''); }} className="w-full mt-6 text-[#5b32f6] dark:text-[#8163f9] font-medium text-sm">
          {isLogin ? 'אין לך חשבון? לחץ כאן להרשמה' : 'כבר יש לך חשבון? התחבר כאן'}
        </button>
      </div>
    </div>
  );
};

const BottomNav = () => {
  const location = useLocation();
  const navItems = [
    { path: '/', icon: Home, label: 'ראשי' },
    { path: '/calendar', icon: CalendarIcon, label: 'משימות' },
    { path: '/goals', icon: Target, label: 'יעדים' },
    { path: '/profile', icon: Settings, label: 'הגדרות' },
  ];

  return (
    <div className="absolute bottom-0 left-0 right-0 bg-white dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 z-30 pb-safe transition-colors shrink-0">
      <div className="flex justify-around items-center h-16 sm:h-20 px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          return (
            <Link key={item.path} to={item.path} className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors relative ${isActive ? 'text-[#5b32f6] dark:text-[#8163f9]' : 'text-slate-400 dark:text-slate-500'}`}>
              {isActive && (
                <motion.div layoutId="navIndicator" className="absolute -top-1 w-8 h-1 bg-[#5b32f6] dark:bg-[#8163f9] rounded-b-full" />
              )}
              <Icon size={20} strokeWidth={isActive ? 2.5 : 2} />
              <span className="text-[10px] sm:text-xs font-bold">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
};

const TaskModal = () => {
  const { isModalOpen, closeModal, modalMode, editingTask, addTask, editTask } = useTasks();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [reminderOffset, setReminderOffset] = useState('0');

  useEffect(() => {
    if (isModalOpen) {
      if (modalMode === 'edit' && editingTask) {
        setTitle(editingTask.title);
        setDate(editingTask.date || new Date().toISOString().split('T')[0]);
        setTime(editingTask.time || '12:00');
        setReminderOffset(editingTask.reminderOffset || '0');
      } else {
        setTitle('');
        setDate(new Date().toISOString().split('T')[0]);
        setTime(new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }));
        setReminderOffset('0');
      }
    }
  }, [isModalOpen, modalMode, editingTask]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (modalMode === 'edit' && editingTask) editTask(editingTask.id, { title, date, time, reminderOffset });
    else addTask({ title, date, time, reminderOffset });
    closeModal();
  };

  return (
    <AnimatePresence>
      {isModalOpen && (
        <div className="absolute inset-0 z-50 flex flex-col justify-end">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeModal} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }} 
            className="relative w-full bg-white dark:bg-slate-900 rounded-t-[32px] p-6 shadow-2xl pb-safe border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-slate-800 dark:text-white">{modalMode === 'add' ? 'משימה חדשה' : 'עריכת משימה'}</h2>
              <button onClick={closeModal} className="p-2 bg-slate-50 dark:bg-slate-800 rounded-full text-slate-400 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"><X size={20} /></button>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">מה צריך לעשות?</label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="שם המשימה..." required 
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" autoFocus />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">תאריך</label>
                  <div className="relative">
                    <CalendarDays size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required 
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
                  </div>
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">שעה</label>
                  <div className="relative">
                    <Clock size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required 
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">תזכורת (התראה קופצת)</label>
                <div className="relative">
                  <Bell size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <select value={reminderOffset} onChange={(e) => setReminderOffset(e.target.value)} 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50 appearance-none">
                    <option value="0">בזמן המשימה</option>
                    <option value="5">5 דקות לפני</option>
                    <option value="15">15 דקות לפני</option>
                    <option value="60">שעה לפני</option>
                  </select>
                </div>
              </div>
              <button type="submit" className="w-full bg-[#5b32f6] text-white font-bold text-lg py-4 rounded-2xl mt-4 active:scale-95 transition-all shadow-md hover:shadow-[#5b32f6]/30">
                {modalMode === 'add' ? 'שמור משימה' : 'עדכן שינויים'}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

const GoalModal = () => {
  const { isGoalModalOpen, closeGoalModal, goalModalMode, editingGoal, addGoal, editGoal } = useGoals();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');

  useEffect(() => {
    if (isGoalModalOpen) {
      if (goalModalMode === 'edit' && editingGoal) {
        setTitle(editingGoal.title);
        setDate(editingGoal.date || new Date().toISOString().split('T')[0]);
      } else {
        setTitle('');
        setDate(new Date().toISOString().split('T')[0]);
      }
    }
  }, [isGoalModalOpen, goalModalMode, editingGoal]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (goalModalMode === 'edit' && editingGoal) editGoal(editingGoal.id, { title, date });
    else addGoal({ title, date });
    closeGoalModal();
  };

  return (
    <AnimatePresence>
      {isGoalModalOpen && (
        <div className="absolute inset-0 z-50 flex flex-col justify-end">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeGoalModal} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }} 
            className="relative w-full bg-white dark:bg-slate-900 rounded-t-[32px] p-6 shadow-2xl pb-safe border-t border-slate-100 dark:border-slate-800">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-slate-800 dark:text-white">{goalModalMode === 'add' ? 'יעד חדש' : 'עריכת יעד'}</h2>
              <button onClick={closeGoalModal} className="p-2 bg-slate-50 dark:bg-slate-800 rounded-full text-slate-400 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"><X size={20} /></button>
            </div>
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">מה היעד שלך?</label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="לדוגמה: לסיים את הפרויקט..." required 
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" autoFocus />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-500 dark:text-slate-400 mb-1.5 px-1">תאריך יעד לביצוע</label>
                <div className="relative">
                  <CalendarDays size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required 
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl pr-12 pl-4 py-3.5 text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#5b32f6]/50" />
                </div>
              </div>
              <button type="submit" className="w-full bg-[#5b32f6] text-white font-bold text-lg py-4 rounded-2xl mt-4 active:scale-95 transition-all shadow-md hover:shadow-[#5b32f6]/30">
                {goalModalMode === 'add' ? 'הוסף יעד' : 'עדכן יעד'}
              </button>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

// ==========================================
// 3. Screens
// ==========================================

const Dashboard = () => {
  const { currentUser } = useAuth();
  const { tasks, openModal } = useTasks();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const { hideCompleted } = useSettings();

  const todayStr = new Date().toISOString().split('T')[0];
  let todayTasks = tasks.filter(t => t.date === todayStr);
  if (hideCompleted) {
    todayTasks = todayTasks.filter(t => !t.done);
  }
  
  const completedTasks = tasks.filter(t => t.date === todayStr && t.done).length;
  const totalTasks = tasks.filter(t => t.date === todayStr).length;
  
  const todayDateObj = new Date();
  const today = todayDateObj.toLocaleDateString('he-IL', { weekday: 'long', month: 'long', day: 'numeric' });
  
  // Greeting Logic Fix
  const currentHour = todayDateObj.getHours();
  let greeting = 'לילה טוב';
  if (currentHour >= 6 && currentHour < 12) greeting = 'בוקר טוב';
  else if (currentHour >= 12 && currentHour < 17) greeting = 'צהריים טובים';
  else if (currentHour >= 17 && currentHour < 21) greeting = 'ערב טוב';

  const displayName = currentUser?.displayName || 'אורח';

  // No overflow-y-auto here to prevent scrollbar, flex-1 keeps it contained
  return (
    <div className="flex flex-col h-full px-6 pt-10 pb-20 sm:pb-24 bg-[#f8f9fc] dark:bg-slate-950 transition-colors overflow-hidden">
      <div className="flex justify-between items-start mb-6 shrink-0">
        <div>
          <h2 className="text-slate-500 dark:text-slate-400 font-medium text-base mb-1">{greeting},</h2>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">{displayName}</h1>
        </div>
        <button onClick={toggleDarkMode} className="bg-white dark:bg-slate-800 p-2.5 rounded-2xl shadow-sm border border-slate-100 dark:border-slate-700 text-[#5b32f6] dark:text-[#8163f9] active:scale-95 transition-transform">
          {isDarkMode ? <Sun size={22} /> : <Moon size={22} />}
        </button>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm mb-6 transition-colors p-6 min-h-[300px]">
        <p className="text-slate-500 dark:text-slate-400 font-medium mb-6 text-sm text-center">{today}</p>
        <div className="relative flex items-center justify-center w-40 h-40 sm:w-48 sm:h-48 rounded-full border-[8px] border-slate-50 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-inner mb-6 transition-colors">
          <svg className="absolute inset-0 w-full h-full -rotate-90 rounded-full" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="46" fill="none" stroke={isDarkMode ? '#1e293b' : '#f1f5f9'} strokeWidth="8" />
            <circle cx="50" cy="50" r="46" fill="none" stroke="#5b32f6" strokeWidth="8" 
              strokeDasharray={`${totalTasks > 0 ? (completedTasks / totalTasks) * 289 : 0} 289`} 
              strokeLinecap="round" className="transition-all duration-1000 ease-out" />
          </svg>
          <div className="flex flex-col items-center text-center z-10">
            <span className="text-3xl sm:text-4xl font-black text-slate-800 dark:text-white">{completedTasks}</span>
            <span className="text-xs sm:text-sm font-bold text-slate-400 dark:text-slate-500">מתוך {totalTasks}</span>
          </div>
        </div>
        <h3 className="font-bold text-base text-slate-700 dark:text-slate-300">התקדמות יומית</h3>
      </div>

      <div className="mt-auto shrink-0 z-10 mb-4">
        <button onClick={() => openModal('add')} className="w-full bg-[#5b32f6] text-white font-bold text-lg py-4 rounded-[20px] shadow-md shadow-[#5b32f6]/20 active:scale-95 transition-all hover:bg-[#4a24d8]">
          הוספת משימה להיום
        </button>
      </div>
    </div>
  );
};

const CalendarView = () => {
  const { tasks, toggleTask, openModal, deleteTask } = useTasks();
  const { hideCompleted } = useSettings();
  const [viewMode, setViewMode] = useState('list'); 
  const [filter, setFilter] = useState('all'); 
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

  const daysOfWeek = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
  
  let displayTasks = tasks;
  
  if (viewMode === 'week' || viewMode === 'month') {
    displayTasks = tasks.filter(t => t.date === selectedDate);
  }
  if (hideCompleted || filter === 'active') {
    displayTasks = displayTasks.filter(t => !t.done);
  } else if (filter === 'completed') {
    displayTasks = displayTasks.filter(t => t.done);
  }

  // Week Logic
  const getWeekDates = () => {
    const curr = new Date(selectedDate);
    const first = curr.getDate() - curr.getDay();
    return Array.from({ length: 7 }).map((_, i) => {
      const date = new Date(curr.setDate(first + i));
      return {
        dateObj: date,
        dateStr: date.toISOString().split('T')[0],
        dayName: daysOfWeek[i],
        dayNum: date.getDate(),
        isBlank: false
      };
    });
  };

  // Month Logic Fix
  const getMonthDates = () => {
    const curr = new Date(selectedDate);
    const year = curr.getFullYear();
    const month = curr.getMonth();
    
    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    
    const dates = [];
    for (let i = 0; i < firstDayOfMonth; i++) {
      dates.push({ isBlank: true, id: `blank-${i}` });
    }
    for (let i = 1; i <= daysInMonth; i++) {
      const d = new Date(year, month, i);
      dates.push({
        dateObj: d,
        dateStr: d.toISOString().split('T')[0],
        dayNum: i,
        isBlank: false
      });
    }
    return dates;
  };

  const gridDates = viewMode === 'month' ? getMonthDates() : getWeekDates();

  const changeMonth = (offset) => {
    const curr = new Date(selectedDate);
    curr.setMonth(curr.getMonth() + offset);
    setSelectedDate(curr.toISOString().split('T')[0]);
  };

  return (
    <div className="flex flex-col h-full px-6 pt-10 pb-28 bg-[#f8f9fc] dark:bg-slate-950 overflow-y-auto hide-scrollbar transition-colors">
      
      <div className="flex justify-between items-center mb-6 shrink-0">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">המשימות שלי</h1>
        <button onClick={() => openModal('add')} className="p-3 bg-[#5b32f6]/10 text-[#5b32f6] dark:text-[#8163f9] rounded-2xl active:scale-95 transition-transform"><Plus size={22} /></button>
      </div>

      <div className="bg-slate-200/50 dark:bg-slate-800/50 p-1 rounded-xl flex mb-6 shrink-0 text-sm font-medium">
        <button onClick={() => setViewMode('list')} className={`flex-1 py-2 rounded-lg transition-all ${viewMode === 'list' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>רשימה</button>
        <button onClick={() => setViewMode('week')} className={`flex-1 py-2 rounded-lg transition-all ${viewMode === 'week' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>שבועי</button>
        <button onClick={() => setViewMode('month')} className={`flex-1 py-2 rounded-lg transition-all ${viewMode === 'month' ? 'bg-white dark:bg-slate-700 shadow-sm text-slate-800 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>חודשי</button>
      </div>

      {(viewMode === 'week' || viewMode === 'month') && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 shadow-sm mb-6 border border-slate-100 dark:border-slate-800 shrink-0">
          <div className="flex justify-between items-center mb-4">
            <button onClick={() => changeMonth(-1)} className="p-1 text-slate-400 hover:text-slate-700"><ChevronRight size={20}/></button>
            <h2 className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-200">
              {new Date(selectedDate).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' })}
            </h2>
            <button onClick={() => changeMonth(1)} className="p-1 text-slate-400 hover:text-slate-700"><ChevronLeft size={20}/></button>
          </div>
          
          <div className="grid grid-cols-7 gap-1 text-center mb-2">
            {daysOfWeek.map(day => (
              <span key={day} className="text-[10px] sm:text-xs font-bold text-slate-400 opacity-70">{day}</span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {gridDates.map((day, i) => {
              if (day.isBlank) return <div key={day.id} className="p-2"></div>;
              
              const isSelected = day.dateStr === selectedDate;
              const hasTasks = tasks.some(t => t.date === day.dateStr && !t.done);
              
              return (
                <div key={day.dateStr} onClick={() => setSelectedDate(day.dateStr)} className={`flex flex-col items-center justify-center p-2 rounded-xl sm:rounded-2xl cursor-pointer transition-all ${isSelected ? 'bg-[#5b32f6] text-white shadow-md' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400'}`}>
                  <span className="text-sm sm:text-base font-medium">{day.dayNum}</span>
                  {hasTasks && !isSelected && <div className="w-1 h-1 sm:w-1.5 sm:h-1.5 bg-[#5b32f6] rounded-full mt-1"></div>}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-4 shrink-0 overflow-x-auto hide-scrollbar pb-2">
        <Filter size={18} className="text-slate-400 mt-2 mr-1 shrink-0" />
        <button onClick={() => setFilter('all')} className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all border ${filter === 'all' ? 'bg-[#5b32f6] text-white border-[#5b32f6]' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}>הכל</button>
        <button onClick={() => setFilter('active')} className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all border ${filter === 'active' ? 'bg-[#5b32f6] text-white border-[#5b32f6]' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}>פתוחות</button>
        <button onClick={() => setFilter('completed')} className={`px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium whitespace-nowrap transition-all border ${filter === 'completed' ? 'bg-[#5b32f6] text-white border-[#5b32f6]' : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'}`}>הושלמו</button>
      </div>

      <div className="flex flex-col gap-3 sm:gap-4">
        {displayTasks.map(task => {
          const taskDateObj = new Date(task.date);
          const formattedDate = taskDateObj.toLocaleDateString('he-IL', { day: '2-digit', month: '2-digit' });
          
          return (
            <div key={task.id} className={`group bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl sm:rounded-3xl flex flex-col border shadow-sm transition-all ${task.done ? 'border-[#5b32f6]/20 bg-[#5b32f6]/5 dark:bg-[#5b32f6]/10 opacity-70' : 'border-slate-100 dark:border-slate-800'}`}>
              <div className="flex items-center justify-between w-full">
                <div className="flex items-center gap-3 sm:gap-4 cursor-pointer flex-1" onClick={() => toggleTask(task.id, task.done)}>
                  <div className={task.done ? "text-[#5b32f6] dark:text-[#8163f9]" : "text-slate-300 dark:text-slate-600"}>{task.done ? <CheckCircle2 size={24} /> : <Circle size={24} />}</div>
                  <div>
                    <p className={`font-bold text-sm sm:text-base ${task.done ? 'text-slate-500 dark:text-slate-500 line-through' : 'text-slate-800 dark:text-slate-100'}`}>{task.title}</p>
                    <div className="flex items-center gap-2 mt-1 text-xs font-medium text-slate-400 dark:text-slate-500">
                      <span className="flex items-center gap-1"><CalendarDays size={12}/> {formattedDate}</span>
                      <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600"></span>
                      <span className="flex items-center gap-1"><Clock size={12}/> {task.time}</span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <button onClick={() => openModal('edit', task)} className="p-1.5 sm:p-2 text-slate-400 hover:text-[#5b32f6] bg-slate-50 dark:bg-slate-800 dark:hover:text-[#8163f9] rounded-full"><Edit2 size={14} /></button>
                  <button onClick={() => deleteTask(task.id)} className="p-1.5 sm:p-2 text-slate-400 hover:text-red-500 bg-slate-50 dark:bg-slate-800 rounded-full"><Trash2 size={14} /></button>
                </div>
              </div>
            </div>
          );
        })}
        {displayTasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400 dark:text-slate-600">
            <CalendarIcon size={40} className="mb-4 opacity-20" />
            <p className="font-medium text-sm sm:text-base">אין משימות לתצוגה</p>
          </div>
        )}
      </div>
    </div>
  );
};

const Goals = () => {
  const { goals, openGoalModal, deleteGoal, toggleGoal } = useGoals();

  return (
    <div className="flex flex-col h-full px-6 pt-10 pb-28 bg-[#f8f9fc] dark:bg-slate-950 overflow-y-auto hide-scrollbar">
      <div className="flex justify-between items-center mb-6 shrink-0">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white">היעדים שלי</h1>
        <button onClick={() => openGoalModal('add')} className="p-3 bg-[#5b32f6]/10 text-[#5b32f6] dark:text-[#8163f9] rounded-2xl active:scale-95 transition-transform"><Plus size={22} /></button>
      </div>

      <div className="flex flex-col gap-3 sm:gap-4">
        {goals.map(goal => {
          const isOverdue = new Date(goal.date) < new Date(new Date().setHours(0,0,0,0)) && !goal.done;
          
          return (
            <div key={goal.id} className={`bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-2xl sm:rounded-3xl flex items-center justify-between border shadow-sm transition-all ${goal.done ? 'border-green-200 dark:border-green-900/30 bg-green-50/50 dark:bg-green-900/10' : 'border-slate-100 dark:border-slate-800'}`}>
              <div className="flex items-center gap-3 sm:gap-4 cursor-pointer flex-1" onClick={() => toggleGoal(goal.id, goal.done)}>
                <div className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center shrink-0 ${goal.done ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400' : 'bg-[#5b32f6]/10 text-[#5b32f6] dark:text-[#8163f9]'}`}>
                  <Flag size={20} />
                </div>
                <div>
                  <p className={`font-bold text-sm sm:text-base ${goal.done ? 'text-slate-500 dark:text-slate-500 line-through' : 'text-slate-800 dark:text-white'}`}>{goal.title}</p>
                  <p className={`text-xs font-medium mt-1 flex items-center gap-1 ${isOverdue ? 'text-red-500' : 'text-slate-400 dark:text-slate-500'}`}>
                    <CalendarDays size={12}/> 
                    יעד לביצוע: {new Date(goal.date).toLocaleDateString('he-IL')}
                    {isOverdue && " (איחור)"}
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 ml-2">
                <button onClick={() => openGoalModal('edit', goal)} className="p-1.5 sm:p-2 text-slate-400 hover:text-[#5b32f6] dark:hover:text-[#8163f9] bg-slate-50 dark:bg-slate-800 rounded-full"><Edit2 size={14} /></button>
                <button onClick={() => deleteGoal(goal.id)} className="p-1.5 sm:p-2 text-slate-400 hover:text-red-500 bg-slate-50 dark:bg-slate-800 rounded-full"><Trash2 size={14} /></button>
              </div>
            </div>
          );
        })}
        {goals.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-slate-400 dark:text-slate-600">
            <Target size={40} className="mb-4 opacity-20" />
            <p className="font-medium text-sm sm:text-base">אין לך יעדים פעילים</p>
          </div>
        )}
      </div>
    </div>
  );
};

const SettingsScreen = () => {
  const { currentUser, removeAccount, updateUserDisplayName } = useAuth();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const { hideCompleted, toggleHideCompleted } = useSettings();
  
  const [isEditingName, setIsEditingName] = useState(false);
  const [newName, setNewName] = useState(currentUser?.displayName || '');
  
  const handleUpdateName = async () => {
    if (newName.trim() && newName !== currentUser.displayName) {
      await updateUserDisplayName(newName);
    }
    setIsEditingName(false);
  };

  return (
    <div className="flex flex-col h-full px-6 pt-10 pb-28 bg-[#f8f9fc] dark:bg-slate-950 overflow-y-auto transition-colors">
      <h1 className="text-2xl sm:text-3xl font-black text-slate-800 dark:text-white mb-6">הגדרות</h1>
      
      <div className="bg-white dark:bg-slate-900 p-5 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm mb-6 flex flex-col gap-6 transition-colors">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 bg-[#5b32f6]/10 text-[#5b32f6] rounded-2xl flex items-center justify-center shrink-0">
            <UserIcon size={28} />
          </div>
          <div className="overflow-hidden flex-1">
            {isEditingName ? (
              <div className="flex gap-2">
                <input type="text" value={newName} onChange={(e) => setNewName(e.target.value)} autoFocus
                  className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1 text-slate-800 dark:text-white w-full focus:outline-none text-sm" />
                <button onClick={handleUpdateName} className="bg-[#5b32f6] text-white px-3 py-1 rounded-lg text-xs font-bold">שמור</button>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div className="overflow-hidden pr-2">
                  <h2 className="font-black text-base sm:text-lg text-slate-800 dark:text-white truncate">{currentUser?.displayName || 'ללא שם'}</h2>
                  <p className="text-slate-500 dark:text-slate-400 text-xs sm:text-sm truncate" dir="ltr">{currentUser?.email}</p>
                </div>
                <button onClick={() => setIsEditingName(true)} className="p-2 text-slate-400 hover:text-[#5b32f6] dark:hover:text-[#8163f9] shrink-0"><Edit2 size={16} /></button>
              </div>
            )}
          </div>
        </div>
      </div>

      <h3 className="font-bold text-sm text-slate-700 dark:text-slate-300 mb-3 px-2">הגדרות אפליקציה</h3>
      <div className="bg-white dark:bg-slate-900 p-3 sm:p-4 rounded-3xl border border-slate-100 dark:border-slate-800 shadow-sm mb-8 flex flex-col gap-2 transition-colors">
        
        <div className="flex items-center justify-between p-2">
          <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 font-medium">
            {isDarkMode ? <Moon size={18} className="text-[#5b32f6]" /> : <Sun size={18} className="text-[#5b32f6]" />}
            מצב חשוך (Dark Mode)
          </div>
          <button onClick={toggleDarkMode} className={`w-12 h-6 rounded-full relative transition-colors ${isDarkMode ? 'bg-[#5b32f6]' : 'bg-slate-200 dark:bg-slate-700'}`}>
            <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all ${isDarkMode ? 'left-0.5' : 'right-0.5'}`}></div>
          </button>
        </div>
        
        <div className="h-px w-full bg-slate-100 dark:bg-slate-800 my-1"></div>

        <div className="flex items-center justify-between p-2">
          <div className="flex items-center gap-3 text-sm text-slate-700 dark:text-slate-200 font-medium">
            <CheckCircle2 size={18} className="text-[#5b32f6]" />
            הסתר משימות שהושלמו
          </div>
          <button onClick={toggleHideCompleted} className={`w-12 h-6 rounded-full relative transition-colors ${hideCompleted ? 'bg-[#5b32f6]' : 'bg-slate-200 dark:bg-slate-700'}`}>
            <div className={`w-5 h-5 bg-white rounded-full absolute top-0.5 transition-all ${hideCompleted ? 'left-0.5' : 'right-0.5'}`}></div>
          </button>
        </div>

      </div>
      
      <div className="flex flex-col gap-3 mt-auto">
        <button onClick={() => signOut(auth)} className="w-full bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-bold text-base py-3.5 rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-transform shadow-sm">
          <LogOut size={18} className="text-slate-400" /> התנתקות
        </button>
        <button onClick={() => window.confirm("למחוק חשבון?") && removeAccount()} className="w-full bg-red-50 dark:bg-red-500/10 text-red-500 font-bold text-base py-3.5 rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-transform">
          <Trash2 size={18} /> מחיקת חשבון
        </button>
      </div>
    </div>
  );
};

// ==========================================
// 4. Main App & Routing
// ==========================================

const ProtectedApp = () => {
  const { currentUser } = useAuth();
  if (!currentUser) return <div className="h-full overflow-y-auto hide-scrollbar"><AuthComponent /></div>; 
  
  return (
    <>
      <div className="h-full w-full overflow-hidden relative z-10 flex flex-col">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/calendar" element={<CalendarView />} />
          <Route path="/goals" element={<Goals />} />
          <Route path="/profile" element={<SettingsScreen />} />
        </Routes>
      </div>
      <BottomNav />
      <TaskModal />
      <GoalModal />
    </>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <SettingsProvider>
        <AuthProvider>
          <TasksProvider>
            <GoalsProvider>
              <Router>
                <div dir="rtl" className="min-h-screen bg-slate-900 md:bg-slate-200 dark:bg-slate-950 flex justify-center items-center font-sans overflow-hidden transition-colors">
                  <div className="w-full h-[100dvh] md:h-[90vh] md:max-w-[400px] bg-[#f8f9fc] dark:bg-[#0f172a] md:rounded-[40px] md:shadow-2xl relative overflow-hidden flex flex-col border-none md:border md:border-slate-800">
                    <ProtectedApp />
                  </div>
                </div>
              </Router>
            </GoalsProvider>
          </TasksProvider>
        </AuthProvider>
      </SettingsProvider>
    </ThemeProvider>
  );
}