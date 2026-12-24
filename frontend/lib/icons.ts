/**
 * Centralized Icon Configuration for KRIKBUZZ LIVE.
 *
 * Rules:
 * - Uses ONLY `lucide-react` (no mixed libraries, no emojis as UI icons).
 * - Standardized strokeWidth (1.85) and size scale across the entire app.
 * - Use closest accurate Lucide icons when no cricket-specific icon exists.
 */

import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Award,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Clock,
  Copy,
  Database,
  Eye,
  EyeOff,
  Filter,
  Flame,
  Gauge,
  Home,
  Info,
  LayoutDashboard,
  LayoutGrid,
  Loader2,
  LockKeyhole,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  MessageSquare,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Send,
  Server,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smile,
  Sparkles,
  StepForward,
  Swords,
  Target,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  X,
  XCircle,
  Zap,
  Sun,
  Moon,
} from "lucide-react";

export const ICON_STROKE_WIDTH = 1.85;

export const ICON_SIZES = {
  xs: 16,
  sm: 18,
  md: 20,
  lg: 24,
  xl: 36,
} as const;

export type IconSize = keyof typeof ICON_SIZES;

export const Icons = {
  // Navigation
  home: Home,
  matches: Radio,
  teams: Shield,
  players: Users,
  leaderboard: Trophy,

  // Cricket (closest semantic Lucide icons — zero misleading mappings)
  cricketBall: CircleDot,
  trophy: Trophy,
  stadium: MapPin,
  target: Target,
  matchup: Swords,
  scoreboard: LayoutGrid,

  // Match Centre
  live: Radio,
  runs: TrendingUp,
  wickets: Flame,
  overs: Clock,
  partnerships: Users,
  runRate: Gauge,
  schedule: CalendarClock,
  play: Play,
  pause: Pause,
  step: StepForward,
  bolt: Zap,
  activity: Activity,

  // Actions
  search: Search,
  filter: Filter,
  refresh: RefreshCw,
  share: Share2,
  copy: Copy,
  settings: Settings,

  // Authentication
  user: UserRound,
  mail: Mail,
  lock: LockKeyhole,
  eye: Eye,
  eyeOff: EyeOff,
  logOut: LogOut,

  // Predictions
  predict: Target,
  check: Check,
  checkCircle: CheckCircle2,
  xCircle: XCircle,
  clock: Clock,
  award: Award,

  // Chat
  chat: MessageCircle,
  chatSquare: MessageSquare,
  send: Send,
  smile: Smile,
  alertCircle: AlertCircle,

  // AI Assistant
  sparkles: Sparkles,
  bot: Bot,
  loader: Loader2,

  // Admin & System
  dashboard: LayoutDashboard,
  database: Database,
  server: Server,
  shieldCheck: ShieldCheck,

  // Feedback
  warning: AlertTriangle,
  info: Info,

  // Navigation & UI controls
  menu: Menu,
  close: X,
  arrowLeft: ArrowLeft,
  arrowRight: ArrowRight,
  arrowUpRight: ArrowUpRight,
  chevronLeft: ChevronLeft,
  chevronRight: ChevronRight,
  sun: Sun,
  moon: Moon,
} as const;

export type IconName = keyof typeof Icons;
