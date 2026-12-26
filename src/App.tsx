import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  increment,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import RegionModal, { REGIONS, RegionFlag, RegionItem } from './components/RegionModal';
import BannerCarousel from './components/BannerCarousel';
import PlayerHistoryDropdown from './components/PlayerHistoryDropdown';
import TopupEventSection from './components/TopupEventSection';
import AccountAccessModal, { type DeviceRecord, type UserProfile } from './components/AccountAccessModal';
import AccessGate, { type AccessBlockReason } from './components/AccessGate';
import DevToolsGuard from './components/DevToolsGuard';
import TermsOfServicePage from './components/TermsOfServicePage';
import { getLocalDeviceInfo } from './utils/device';
import {
  auth,
  db,
  generateAccessCode,
  handleFirestoreError,
  isAdminEmail,
  OperationType,
} from './firebase';

const ICONO_FF = 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/icon.png';
const URL_DIAMANTE = 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/point.png';

function StepBadge({ num }: { num: number }) {
  return (
    <div className="grid shrink-0 items-center" data-marker="true">
      <svg
        width="1em"
        height="1em"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="col-start-1 row-start-1 text-[26px] text-[#e4372e]"
      >
        <path
          d="M0 3C0 1.34315 1.34315 0 3 0H21C22.6569 0 24 1.34315 24 3V15.7574C24 16.553 23.6839 17.3161 23.1213 17.8787L17.8787 23.1213C17.3161 23.6839 16.553 24 15.7574 24H3C1.34315 24 0 22.6569 0 21V3Z"
          fill="currentColor"
        />
      </svg>
      <div className="col-start-1 row-start-1 text-center font-['Inter'] text-sm/none font-semibold tracking-normal text-white">
        {num}
      </div>
    </div>
  );
}

function QuestionIcon() {
  return (
    <svg width="1em" height="1em" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M4.8999 5.39848C4.89981 4.44579 5.67209 3.67344 6.62478 3.67344H7.37471C8.33038 3.67344 9.09977 4.45392 9.09971 5.40371C9.09967 6.05546 8.73195 6.65677 8.14619 6.94967L7.57416 7.23571C7.49793 7.27382 7.44978 7.35173 7.44978 7.43695V7.49844C7.44978 7.78839 7.21473 8.02344 6.92478 8.02344C6.63483 8.02344 6.39978 7.78839 6.39978 7.49844V7.43695C6.39978 6.95403 6.67262 6.51255 7.10456 6.29657L7.6766 6.01053C7.90385 5.8969 8.0497 5.66087 8.04971 5.40365C8.04973 5.0279 7.74459 4.72344 7.37471 4.72344H6.62478C6.25203 4.72344 5.94987 5.02563 5.9499 5.39838C5.94993 5.68833 5.7149 5.9234 5.42495 5.92343C5.135 5.92346 4.89993 5.68843 4.8999 5.39848Z"
        fill="currentColor"
      />
      <path
        d="M6.9999 10.1484C7.3865 10.1484 7.6999 9.83504 7.6999 9.44844C7.6999 9.06184 7.3865 8.74844 6.9999 8.74844C6.6133 8.74844 6.2999 9.06184 6.2999 9.44844C6.2999 9.83504 6.6133 10.1484 6.9999 10.1484Z"
        fill="currentColor"
      />
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M0.524902 6.99844C0.524902 3.42239 3.42386 0.523438 6.9999 0.523438C10.5759 0.523438 13.4749 3.42239 13.4749 6.99844C13.4749 10.5745 10.5759 13.4734 6.9999 13.4734C3.42386 13.4734 0.524902 10.5745 0.524902 6.99844ZM6.9999 1.57344C4.00376 1.57344 1.5749 4.00229 1.5749 6.99844C1.5749 9.99458 4.00376 12.4234 6.9999 12.4234C9.99605 12.4234 12.4249 9.99458 12.4249 6.99844C12.4249 4.00229 9.99605 1.57344 6.9999 1.57344Z"
        fill="currentColor"
      />
    </svg>
  );
}

function SocialLoginIcons() {
  return (
    <div className="flex items-center gap-4">
      <a className="shrink-0 rounded-full bg-[#006AFC] p-1.5 transition-opacity hover:opacity-70" href="#facebook" onClick={(e) => e.preventDefault()}>
        <svg width="1em" height="1em" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 brightness-0 invert" aria-label="Facebook logo">
          <path fillRule="evenodd" clipRule="evenodd" d="M25 14.0672C25 7.95496 20.0751 3 14 3C7.92486 3 3 7.95496 3 14.0672C3 19.5912 7.02254 24.1697 12.2812 25V17.2663H9.48828V14.0672H12.2812V11.629C12.2812 8.85525 13.9235 7.32313 16.4361 7.32313C17.6396 7.32313 18.8984 7.53929 18.8984 7.53929V10.2629H17.5114C16.1449 10.2629 15.7188 11.116 15.7188 11.9912V14.0672H18.7695L18.2818 17.2663H15.7188V25C20.9775 24.1697 25 19.5912 25 14.0672Z" fill="#006AFC" />
        </svg>
      </a>
      <a className="shrink-0 rounded-full bg-white p-1.5 outline outline-1 -outline-offset-1 outline-line transition-opacity hover:opacity-70" href="#google" onClick={(e) => e.preventDefault()}>
        <svg width="1em" height="1em" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" aria-label="Google logo">
          <path d="M8.18376 14.0001C8.18376 13.3651 8.29209 12.756 8.48376 12.1851L5.11876 9.66846C4.44268 11.0122 4.09159 12.4959 4.09376 14.0001C4.09376 15.5568 4.46209 17.0251 5.11709 18.3285L8.48043 15.8076C8.28432 15.2252 8.18412 14.6147 8.18376 14.0001Z" fill="#FBBC05" />
          <path d="M14.0922 8.22266C15.5005 8.22266 16.773 8.71099 17.773 9.51099L20.6822 6.66682C18.9097 5.15599 16.6372 4.22266 14.0922 4.22266C10.1405 4.22266 6.74385 6.43516 5.11719 9.66849L8.48385 12.1852C9.25885 9.88016 11.4689 8.22266 14.0922 8.22266Z" fill="#EA4335" />
          <path d="M14.0922 19.7774C11.468 19.7774 9.25802 18.1199 8.48219 15.8149L5.11719 18.3316C6.74302 21.5649 10.1397 23.7774 14.0922 23.7774C16.5305 23.7774 18.8589 22.9299 20.6072 21.3408L17.4122 18.9224C16.5114 19.4783 15.3764 19.7774 14.0914 19.7774" fill="#34A853" />
          <path d="M23.6396 14.0002C23.6396 13.4227 23.5479 12.8002 23.4121 12.2227H14.0938V16.0002H19.4571C19.1896 17.2885 18.4596 18.2785 17.4154 18.9227L20.6096 21.341C22.4454 19.6727 23.6396 17.1877 23.6396 14.0002Z" fill="#4285F4" />
        </svg>
      </a>
      <a className="shrink-0 rounded-full bg-white p-1.5 outline outline-1 -outline-offset-1 outline-line transition-opacity hover:opacity-70" href="#twitter" onClick={(e) => e.preventDefault()}>
        <svg width="1em" height="1em" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" aria-label="Twitter logo">
          <path d="M15.7124 12.3123L22.4133 4.5H20.8254L15.0071 11.2833L10.3599 4.5H5L12.0274 14.7576L5 22.95H6.58799L12.7324 15.7866L17.6401 22.95H23L15.7121 12.3123H15.7124ZM13.5375 14.848L12.8255 13.8265L7.16017 5.69895H9.59922L14.1712 12.2582L14.8832 13.2796L20.8262 21.8056H18.3871L13.5375 14.8484V14.848Z" fill="black" />
        </svg>
      </a>
      <a className="shrink-0 rounded-full bg-[#0077FF] p-1.5 transition-opacity hover:opacity-70" href="#vk" onClick={(e) => e.preventDefault()}>
        <svg width="1em" height="1em" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 brightness-0 invert" aria-label="Logotipo de VK">
          <path fillRule="evenodd" clipRule="evenodd" d="M14.4646 25H13.5486H13.5485C8.57479 25 6.0888 25 4.5444 23.4556C3 21.9112 3 19.4252 3 14.4647V14.4646V13.5354V13.5354C3 8.57392 3 6.0888 4.5444 4.54441C6.0888 3 8.5748 3 13.5486 3H14.4646C19.4375 3 21.9376 3 23.4688 4.54441C25 6.0888 25 8.57568 25 13.5354V14.4646V14.5897C25.0001 19.4671 25.0002 21.9242 23.4688 23.4556C21.9244 25 19.4375 25 14.4647 25H14.4646ZM6.71055 9.70059C6.82759 15.4197 9.83807 18.8614 14.7986 18.8614H15.0864V15.5895C16.8921 15.7726 18.2403 17.1207 18.7903 18.8614H21.3942C20.6876 16.2575 18.8554 14.8178 17.7167 14.2678C18.8554 13.5875 20.4649 11.9384 20.8442 9.70059H18.4761C17.9781 11.5195 16.4997 13.1687 15.0864 13.3253V9.70059H12.6778V16.048C11.2126 15.6846 9.30127 13.9017 9.22295 9.70059H6.71055Z" fill="#0077FF" />
        </svg>
      </a>
      <a className="shrink-0 rounded-full bg-white p-1.5 outline outline-1 -outline-offset-1 outline-line transition-opacity hover:opacity-70" href="#apple" onClick={(e) => e.preventDefault()}>
        <svg width="1em" height="1em" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" aria-label="Apple logo">
          <path d="M15.5466 6.50691C16.0048 6.34924 16.463 6.04836 16.9212 5.60425C17.4367 5.07443 17.8161 4.50153 18.0594 3.88555C18.3027 3.26957 18.4243 2.70377 18.4243 2.18817V1.90905C18.3955 1.82289 18.381 1.7656 18.381 1.73718C18.381 1.72297 18.3774 1.70854 18.37 1.69387C18.3627 1.6792 18.359 1.66477 18.359 1.65056L18.3157 1.5L18.1652 1.54331C16.7191 1.87284 15.6882 2.48882 15.0724 3.39125C14.4423 4.27948 14.1202 5.33934 14.106 6.57084V6.74271L14.2565 6.7214C14.8151 6.66411 15.2446 6.59238 15.5452 6.50622L15.5466 6.50691ZM22.8492 17.5066C22.133 17.2916 21.4959 16.7831 20.9378 15.981C20.3792 15.1648 20.1 14.2481 20.1 13.2311C20.1 12.3003 20.3648 11.4551 20.8945 10.6957C21.1809 10.2805 21.6535 9.79351 22.3124 9.23482L22.4196 9.12757L22.3337 9.02033C21.8755 8.44743 21.4244 8.01065 20.9804 7.70999C20.1643 7.13709 19.2335 6.85775 18.1879 6.87196C17.5579 6.87196 16.8062 7.01518 15.9329 7.30163C15.1168 7.58808 14.5296 7.73131 14.1713 7.73131C13.8849 7.73131 13.3193 7.60229 12.4744 7.34425C11.5722 7.08622 10.8061 6.9572 10.176 6.9572C9.43148 6.9572 8.74418 7.11487 8.11415 7.43019C7.49833 7.74551 6.94712 8.21827 6.46051 8.84846C5.48684 10.1088 5 11.7201 5 13.6821C5 14.7422 5.15762 15.8092 5.47286 16.883C5.7881 17.9431 6.26074 19.0316 6.89076 20.1485C8.16501 22.3828 9.47523 23.5 10.8214 23.5C11.2654 23.5 11.8453 23.3568 12.561 23.0703C13.2341 22.7981 13.8139 22.662 14.3005 22.662C14.8302 22.662 15.4531 22.791 16.1693 23.049C16.9711 23.3355 17.5796 23.4787 17.9948 23.4787C19.1403 23.4787 20.2716 22.6264 21.3886 20.922C22.1048 19.8335 22.6274 18.7591 22.9564 17.6991L22.9997 17.5485L22.8492 17.5066Z" fill="black" />
        </svg>
      </a>
    </div>
  );
}

interface PackageItem {
  id: string;
  cant: number;
  precio: number;
  nombre?: string;
  nombreEn?: string;
  img?: string;
  descripcion?: string;
  descripcionEn?: string;
}

const DIAMOND_PACKAGES: PackageItem[] = [
  { id: 'd-100', cant: 100, precio: 0.99 },
  { id: 'd-310', cant: 310, precio: 2.99 },
  { id: 'd-520', cant: 520, precio: 4.99 },
  { id: 'd-1060', cant: 1060, precio: 9.99 },
  { id: 'd-2180', cant: 2180, precio: 19.99 },
  { id: 'd-5600', cant: 5600, precio: 49.99 },
];

const SPECIAL_OFFERS: PackageItem[] = [
  {
    id: 's-semanal',
    cant: 100,
    precio: 1.99,
    nombre: 'Tarjeta Semanal',
    nombreEn: 'Weekly Membership',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/rebate/0000/000/002/logo.png',
    descripcion: '¡340 diamantes en total! (60 diamantes al instante, 40 diamantes diarios por 7 días)',
    descripcionEn: '340 diamonds in total! (60 diamonds instantly, 40 diamonds daily for 7 days)',
  },
  {
    id: 's-basica',
    cant: 50,
    precio: 0.49,
    nombre: 'Semanal Básica',
    nombreEn: 'Weekly Lite',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/rebate/0000/004/010/logo.png',
    descripcion: '¡80 diamantes en total! (10 diamantes al instante, 10 diamantes diarios por 7 días)',
    descripcionEn: '80 diamonds in total! (10 diamonds instantly, 10 diamonds daily for 7 days)',
  },
  {
    id: 's-mensual',
    cant: 500,
    precio: 9.99,
    nombre: 'Tarjeta Mensual',
    nombreEn: 'Monthly Membership',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/rebate/0000/081/041/logo.png',
    descripcion: '¡1800 diamantes en total! (300 diamantes al instante, 50 diamantes diarios por 30 días)',
    descripcionEn: '1800 diamonds in total! (300 diamonds instantly, 50 diamonds daily for 30 days)',
  },
  {
    id: 's-rey',
    cant: 2500,
    precio: 4.99,
    nombre: 'Conjunto Rey Sinfonía Explosiva',
    nombreEn: 'Explosive Symphony King Bundle',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0710/037/026/es/logo.png',
    descripcion: 'Por tiempo limitado, este conjunto clásico (masculino) con 50% de descuento',
    descripcionEn: 'For a limited time, this classic (male) bundle is 50% off',
  },
  {
    id: 's-reina',
    cant: 2500,
    precio: 4.99,
    nombre: 'Conjunto Reina Melodía Explosiva',
    nombreEn: 'Explosive Melody Queen Bundle',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0710/037/027/es/logo.png',
    descripcion: 'Por tiempo limitado, este conjunto clásico (femenino) con 50% de descuento',
    descripcionEn: 'For a limited time, this classic (female) bundle is 50% off',
  },
  {
    id: 's-pb',
    cant: 150,
    precio: 2.99,
    nombre: 'Tarjeta PB',
    nombreEn: 'BP Card',
    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/item/0803/000/000/logo.png',
    descripcion: 'Compra directa del PB (no comprar si ya has realizado la compra en el juego; de lo contrario, solo obtendrás 10 tokens FF)',
    descripcionEn: 'Direct BP purchase (do not buy if you already purchased it in-game, otherwise you will only receive 10 FF tokens)',
  },
];

type ActiveScreen = 'main' | 'resumen' | 'loading-paypal' | 'metodos' | 'loading-exito' | 'exito';

function fmt(v: number): string {
  return `US$ ${v.toFixed(2).replace('.', ',')}`;
}

function fmtMonto(v: number): string {
  return `$ ${v.toFixed(2).replace('.', ',')}`;
}

function calcBonus(cant: number): number {
  return Math.floor(cant * 0.1);
}

function generateIdMov(): string {
  const prefijos = ['446', '772', '891', '305', '912', '554', '208', '619'];
  const prefijoAleatorio = prefijos[Math.floor(Math.random() * prefijos.length)];
  return (
    prefijoAleatorio +
    Date.now().toString().slice(-6) +
    Math.floor(Math.random() * 1e9)
      .toString()
      .padStart(9, '0')
  );
}

function formatSaldo(saldo: number): string {
  const totalRedondeado = Math.round(saldo * 100) / 100;
  const partes = totalRedondeado.toFixed(2).split('.');
  const dec = (partes[1] || '00').padEnd(2, '0');
  const entero = partes[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `$ ${entero},${dec} USD disponibles`;
}

const BANNER_SLIDES = [
  {
    id: 'bonus',
    src: 'https://contentgarena-a.akamaihd.net/GOP/newshop_banners/AFBFF1E76C41E78C.jpg?v=1768501671',
    alt: '+10% ¡Bonus de diamantes todos los días!',
    href: undefined,
    external: false,
  },
  {
    id: 'oficial',
    src: 'https://contentgarena-a.akamaihd.net/GOP/newshop_banners/24-12-25-900x340FF.jpg?v=1766608448',
    alt: 'Sitio Oficial de Recargas Pagostore',
    href: undefined,
    external: false,
  },
  {
    id: 'es-banner-2',
    src: 'https://contentgarena-a.akamaihd.net/GOP/newshop_banners/519EA1211E77EC03.jpg?v=1797986012',
    alt: 'Banner Promocional Free Fire',
    href: undefined,
    external: false,
  },
];

const BANNER_SLIDES_EN = [
  {
    id: 'en-banner-0',
    src: 'https://contentgarena-a.akamaihd.net/GOP/newshop_banners/02-06-25-690x300FFEN.jpg?v=1768426077',
    alt: 'Free Fire Official Topup Banner',
    href: undefined,
    external: false,
  },
  {
    id: 'en-banner-1',
    src: 'https://contentgarena-a.akamaihd.net/GOP/newshop_banners/3B8DFDB97FA0A4D3.jpg?v=1768580509',
    alt: 'Free Fire Bonus Diamonds Banner',
    href: undefined,
    external: false,
  },
];

interface RecentPlayer {
  id: string;
  nickname: string;
}

const HISTORY_STORAGE_KEY = 'pagostore_recent_players';
const TOPUP_EVENT_STORAGE_KEY = 'pagostore_topup_event_by_id_v1';

interface TopupEventProgressEntry {
  points: number;
  claimed: boolean;
}

type TopupEventProgressMap = Record<string, TopupEventProgressEntry>;

export default function App() {
  const [selectedGame, setSelectedGame] = useState<'freefire' | 'deltaforce' | 'mhoutlanders'>('freefire');
  const [activeBannerIdx, setActiveBannerIdx] = useState(0);
  const [playerId, setPlayerId] = useState('');
  const [verifiedId, setVerifiedId] = useState('');
  const [verifiedNickname, setVerifiedNickname] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [showIdHelpModal, setShowIdHelpModal] = useState(false);
  const [idValido, setIdValido] = useState(false);
  const [estadoMsg, setEstadoMsg] = useState<{ text: string; type: 'invalido' | 'verificado' | 'cargando' } | null>(null);
  const [channelHighlighted, setChannelHighlighted] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [recentPlayers, setRecentPlayers] = useState<RecentPlayer[]>(() => {
    try {
      const saved = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (!saved) return [];
      const parsed = JSON.parse(saved) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is RecentPlayer =>
            Boolean(item && typeof item === 'object' && typeof (item as RecentPlayer).id === 'string' && typeof (item as RecentPlayer).nickname === 'string')
        )
        .slice(0, 3);
    } catch {
      return [];
    }
  });

  const [activeTab, setActiveTab] = useState<'compra' | 'canjear'>('compra');
  const [redeemCode, setRedeemCode] = useState('');
  const [redeemFeedback, setRedeemFeedback] = useState<string | null>(null);
  const [selectedPkg, setSelectedPkg] = useState<PackageItem | null>(DIAMOND_PACKAGES[0]);
  const [topupEventById, setTopupEventById] = useState<TopupEventProgressMap>(() => {
    try {
      const saved = localStorage.getItem(TOPUP_EVENT_STORAGE_KEY);
      if (!saved) return {};
      const parsed = JSON.parse(saved) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
      const clean: TopupEventProgressMap = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          const entry = v as Record<string, unknown>;
          const pts = typeof entry.points === 'number' && Number.isFinite(entry.points) && entry.points >= 0 ? entry.points : 0;
          clean[k] = { points: pts, claimed: Boolean(entry.claimed) };
        }
      }
      return clean;
    } catch {
      return {};
    }
  });
  const [popoverOpen, setPopoverOpen] = useState(false);

  const [screen, setScreen] = useState<ActiveScreen>('main');
  const [isBuyingDelay, setIsBuyingDelay] = useState(false);
  const [isCompletingPay, setIsCompletingPay] = useState(false);

  const [showTicketsModal, setShowTicketsModal] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [modalHistoryOpen, setModalHistoryOpen] = useState(false);

  const [selectedRegion, setSelectedRegion] = useState<RegionItem>(
    REGIONS.find((r) => r.id === 'LATAM') || { id: 'LATAM', name: 'Resto de LATAM' }
  );
  const [selectedLang, setSelectedLang] = useState<'ES' | 'EN'>('ES');
  const [showRegionModal, setShowRegionModal] = useState(false);
  const regionButtonRef = useRef<HTMLButtonElement | null>(null);
  const [showTermsPage, setShowTermsPage] = useState(false);
  const [offerInfoModal, setOfferInfoModal] = useState<PackageItem | null>(null);

  useEffect(() => {
    if (!offerInfoModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOfferInfoModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [offerInfoModal]);

  const OWNER_CONFIG_KEY = 'pagostore_owner_paypal_config';
  const readOwnerConfig = (): { avatar: string | null; saldo: number; strike: boolean } => {
    try {
      const raw = localStorage.getItem(OWNER_CONFIG_KEY);
      if (!raw) return { avatar: null, saldo: 10500.0, strike: false };
      const parsed = JSON.parse(raw) as { avatar?: unknown; saldo?: unknown; strike?: unknown };
      return {
        avatar: typeof parsed.avatar === 'string' && parsed.avatar.trim() ? parsed.avatar : null,
        saldo: typeof parsed.saldo === 'number' && Number.isFinite(parsed.saldo) && parsed.saldo >= 0 ? parsed.saldo : 10500.0,
        strike: Boolean(parsed.strike),
      };
    } catch {
      return { avatar: null, saldo: 10500.0, strike: false };
    }
  };
  const initialOwnerConfig = readOwnerConfig();

  const [saldoPaypal, setSaldoPaypal] = useState(initialOwnerConfig.saldo);
  const [paypalAvatar, setPaypalAvatar] = useState<string | null>(initialOwnerConfig.avatar);
  const [strikethroughBalance, setStrikethroughBalance] = useState(initialOwnerConfig.strike);
  const [showOwnerPanel, setShowOwnerPanel] = useState(false);
  const [ownerAvatarDraft, setOwnerAvatarDraft] = useState<string>(initialOwnerConfig.avatar || '');
  const [ownerSaldoDraft, setOwnerSaldoDraft] = useState<string>(initialOwnerConfig.saldo.toFixed(2));
  const [ownerStrikeDraft, setOwnerStrikeDraft] = useState<boolean>(initialOwnerConfig.strike);

  const [promoCode, setPromoCode] = useState('');
  const [paymentCancelled, setPaymentCancelled] = useState(false);
  const [isPayPalLoading, setIsPayPalLoading] = useState(false);
  const [txId, setTxId] = useState('00900000');
  const [txTime, setTxTime] = useState('20/7/2026, 16:01:54');
  const [copiedId, setCopiedId] = useState(false);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [accessNowMs, setAccessNowMs] = useState(() => Date.now());
  const [deviceBlocked, setDeviceBlocked] = useState(false);

  const localDevice = useMemo(() => getLocalDeviceInfo(), []);

  const idInputRef = useRef<HTMLInputElement>(null);
  const historyContainerRef = useRef<HTMLDivElement>(null);
  const modalHistoryRef = useRef<HTMLDivElement>(null);
  const popoverPanelRef = useRef<HTMLDivElement>(null);
  const popoverBtnRef = useRef<HTMLButtonElement>(null);
  const popoverCloseTimerRef = useRef<number | null>(null);
  const paypalLoadTimerRef = useRef<number | null>(null);
  const ownerHoldTimerRef = useRef<number | null>(null);

  const openPopover = () => {
    if (popoverCloseTimerRef.current !== null) {
      window.clearTimeout(popoverCloseTimerRef.current);
      popoverCloseTimerRef.current = null;
    }
    setPopoverOpen(true);
  };

  const scheduleClosePopover = () => {
    if (popoverCloseTimerRef.current !== null) {
      window.clearTimeout(popoverCloseTimerRef.current);
    }
    popoverCloseTimerRef.current = window.setTimeout(() => {
      popoverCloseTimerRef.current = null;
      setPopoverOpen(false);
    }, 150);
  };

  useEffect(() => {
    return () => {
      if (popoverCloseTimerRef.current !== null) {
        window.clearTimeout(popoverCloseTimerRef.current);
      }
      if (paypalLoadTimerRef.current !== null) {
        window.clearTimeout(paypalLoadTimerRef.current);
      }
    };
  }, []);

  const isUserAdmin = Boolean(
    fbUser && fbUser.emailVerified && (isAdminEmail(fbUser.email) || userProfile?.role === 'admin')
  );
  const accessBlockReason: AccessBlockReason = (() => {
    if (!fbUser || isUserAdmin || !userProfile) return null;
    if (userProfile.blocked) return 'account-blocked';
    if (deviceBlocked) return 'device-blocked';
    return null;
  })();
  const hasActiveAccess =
    isUserAdmin ||
    Boolean(!accessBlockReason && userProfile?.active && userProfile.expiresAtMs > accessNowMs);

  useEffect(() => {
    if (!fbUser || isUserAdmin || !userProfile?.active || userProfile.expiresAtMs <= 0) return;
    setAccessNowMs(Date.now());
    const timer = window.setInterval(() => {
      setAccessNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [fbUser?.uid, isUserAdmin, userProfile?.active, userProfile?.expiresAtMs]);

  const bonus = selectedPkg ? calcBonus(selectedPkg.cant) : calcBonus(DIAMOND_PACKAGES[0].cant);
  const baseCant = selectedPkg ? selectedPkg.cant : DIAMOND_PACKAGES[0].cant;
  const totalDiamantes = baseCant + bonus;
  const precioActual = selectedPkg ? selectedPkg.precio : DIAMOND_PACKAGES[0].precio;
  const isSpecialOffer = Boolean(selectedPkg?.nombre);

  useEffect(() => {
    let profileUnsub: (() => void) | null = null;
    let deviceUnsub: (() => void) | null = null;

    const authUnsub = onAuthStateChanged(auth, async (u) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (deviceUnsub) {
        deviceUnsub();
        deviceUnsub = null;
      }

      setFbUser(u);
      setAuthError(null);
      setDeviceBlocked(false);

      if (!u) {
        setUserProfile(null);
        setAuthReady(true);
        return;
      }

      if (!u.email || !u.emailVerified) {
        setUserProfile(null);
        setAuthError('Tu correo debe estar verificado para usar el control de tiempo.');
        setAuthReady(true);
        return;
      }

      const userRef = doc(db, 'users', u.uid);
      const deviceRef = doc(db, 'users', u.uid, 'devices', localDevice.deviceId);
      const safeDisplayName = (u.displayName || u.email.split('@')[0] || 'Usuario').slice(0, 100);
      const safePhoto = u.photoURL && u.photoURL.length <= 500 ? u.photoURL : undefined;
      const shouldBeAdmin = isAdminEmail(u.email) && u.emailVerified;

      const userCode = generateAccessCode(u.uid);

      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          const payload: Record<string, unknown> = {
            uid: u.uid,
            email: u.email.trim().toLowerCase().slice(0, 150),
            displayName: safeDisplayName,
            accessCode: userCode,
            role: shouldBeAdmin ? 'admin' : 'user',
            active: shouldBeAdmin,
            expiresAtMs: 0,
            totalQueries: 0,
            blocked: false,
            activeDeviceId: '',
            activeDeviceLabel: '',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (safePhoto) payload.photoURL = safePhoto;
          await setDoc(userRef, payload);
        } else {
          const existing = snap.data() as UserProfile;
          const patch: Record<string, unknown> = {};
          if (existing.displayName !== safeDisplayName) {
            patch.displayName = safeDisplayName;
          }
          if (safePhoto && existing.photoURL !== safePhoto) {
            patch.photoURL = safePhoto;
          }
          if (!existing.accessCode) {
            patch.accessCode = userCode;
          }
          if (shouldBeAdmin && (existing.role !== 'admin' || !existing.active)) {
            patch.role = 'admin';
            patch.active = true;
          }
          if (Object.keys(patch).length > 0) {
            patch.updatedAt = serverTimestamp();
            await updateDoc(userRef, patch);
          }
        }
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${u.uid}`);
        } catch {
          // Structured error logged above
        }
      }

      if (!shouldBeAdmin) {
        try {
          const devSnap = await getDoc(deviceRef);
          if (!devSnap.exists()) {
            await setDoc(deviceRef, {
              ownerId: u.uid,
              deviceId: localDevice.deviceId,
              label: localDevice.label,
              platform: localDevice.platform,
              screen: localDevice.screen,
              timezone: localDevice.timezone,
              blocked: false,
              firstSeenAt: serverTimestamp(),
              lastSeenAt: serverTimestamp(),
            });
          } else {
            setDeviceBlocked(Boolean((devSnap.data() as DeviceRecord).blocked));
            await updateDoc(deviceRef, {
              label: localDevice.label,
              platform: localDevice.platform,
              screen: localDevice.screen,
              timezone: localDevice.timezone,
              lastSeenAt: serverTimestamp(),
            });
          }
        } catch (err) {
          try {
            handleFirestoreError(
              err,
              OperationType.WRITE,
              `users/${u.uid}/devices/${localDevice.deviceId}`
            );
          } catch {
            // Structured error logged above
          }
        }

        deviceUnsub = onSnapshot(
          deviceRef,
          (devSnap) => {
            if (devSnap.exists()) {
              const dev = devSnap.data() as DeviceRecord;
              setDeviceBlocked(Boolean(dev.blocked));
            } else {
              setDeviceBlocked(false);
            }
          },
          (err) => {
            try {
              handleFirestoreError(
                err,
                OperationType.GET,
                `users/${u.uid}/devices/${localDevice.deviceId}`
              );
            } catch {
              // Structured error logged above
            }
          }
        );
      }

      profileUnsub = onSnapshot(
        userRef,
        (docSnap) => {
          if (docSnap.exists()) {
            setUserProfile(docSnap.data() as UserProfile);
          }
          setAuthReady(true);
        },
        (err) => {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${u.uid}`);
          } catch {
            // Structured error logged above
          }
          setAuthReady(true);
        }
      );
    });

    return () => {
      authUnsub();
      if (profileUnsub) profileUnsub();
      if (deviceUnsub) deviceUnsub();
    };
  }, [localDevice]);

  useEffect(() => {
    if (!fbUser || isUserAdmin || !localDevice.deviceId) return;
    const deviceRef = doc(db, 'users', fbUser.uid, 'devices', localDevice.deviceId);
    const ping = async () => {
      if (document.visibilityState !== 'visible') return;
      try {
        await updateDoc(deviceRef, {
          lastSeenAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient offline/permission heartbeat errors
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void ping();
      }
    };
    const handleFocus = () => {
      void ping();
    };
    void ping();
    const timer = window.setInterval(() => {
      void ping();
    }, 8000);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
    };
  }, [fbUser?.uid, isUserAdmin, localDevice.deviceId]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      auth.languageCode = 'es';
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, provider);
    } catch (err) {
      const fbErr = err as { code?: string; message?: string };
      const code = fbErr?.code || 'unknown';
      console.error('Google Sign-In error:', code, fbErr?.message);

      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Este dominio (${window.location.hostname}) no está autorizado en Firebase Auth. Agrégalo en Authentication → Settings → Authorized domains.`
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          'El inicio de sesión con Google no está habilitado en Firebase Authentication.'
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'El navegador bloqueó la ventana de Google. Permite ventanas emergentes o abre la app en una pestaña nueva.'
        );
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Se cerró la ventana de Google antes de terminar el inicio de sesión.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('Error de red al conectar con Google. Revisa tu conexión e intenta de nuevo.');
      } else if (code === 'auth/web-storage-unsupported' || code === 'auth/operation-not-supported-in-this-environment') {
        setAuthError(
          'Este entorno bloquea el almacenamiento de sesión de Google. Abre la app en una pestaña nueva del navegador.'
        );
      } else {
        setAuthError(`No se pudo iniciar sesión con Google (${code}). Intenta de nuevo.`);
      }
    }
  };

  const handleGoogleSignOut = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setUserProfile(null);
    } catch {
      setAuthError('No se pudo cerrar sesión.');
    }
  };

  const recordPlayerQuery = async (uidNum: string, nickname: string, serverCode: string) => {
    if (!fbUser || !fbUser.emailVerified) return;
    const canLog =
      isUserAdmin ||
      Boolean(!accessBlockReason && userProfile?.active && userProfile.expiresAtMs > Date.now());
    if (!canLog) return;

    const cleanUid = uidNum.replace(/\D/g, '').slice(0, 15);
    const cleanNick = nickname.trim().slice(0, 100);
    const cleanServer = serverCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    if (!/^[0-9]{5,15}$/.test(cleanUid) || !cleanNick || !/^[A-Z0-9]{2,10}$/.test(cleanServer)) {
      return;
    }

    const queriesPath = `users/${fbUser.uid}/queries`;
    try {
      await addDoc(collection(db, 'users', fbUser.uid, 'queries'), {
        ownerId: fbUser.uid,
        playerId: cleanUid,
        nickname: cleanNick,
        server: cleanServer,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', fbUser.uid), {
        totalQueries: increment(1),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, queriesPath);
      } catch {
        // Non-blocking: UI verification stays successful
      }
    }
  };

  useEffect(() => {
    const clearHoldTimer = () => {
      if (ownerHoldTimerRef.current !== null) {
        window.clearTimeout(ownerHoldTimerRef.current);
        ownerHoldTimerRef.current = null;
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      clearHoldTimer();
      ownerHoldTimerRef.current = window.setTimeout(() => {
        ownerHoldTimerRef.current = null;
        setOwnerAvatarDraft(paypalAvatar || '');
        setOwnerSaldoDraft(saldoPaypal.toFixed(2));
        setOwnerStrikeDraft(strikethroughBalance);
        setShowOwnerPanel(true);
      }, 3000);
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', clearHoldTimer);
    window.addEventListener('pointercancel', clearHoldTimer);
    window.addEventListener('blur', clearHoldTimer);
    window.addEventListener('contextmenu', clearHoldTimer);

    return () => {
      clearHoldTimer();
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', clearHoldTimer);
      window.removeEventListener('pointercancel', clearHoldTimer);
      window.removeEventListener('blur', clearHoldTimer);
      window.removeEventListener('contextmenu', clearHoldTimer);
    };
  }, [paypalAvatar, saldoPaypal, strikethroughBalance]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        popoverOpen &&
        popoverPanelRef.current &&
        popoverBtnRef.current &&
        !popoverPanelRef.current.contains(target) &&
        !popoverBtnRef.current.contains(target)
      ) {
        setPopoverOpen(false);
      }
      if (
        historyOpen &&
        historyContainerRef.current &&
        !historyContainerRef.current.contains(target) &&
        !(target instanceof Element && target.closest('[data-history-sheet]'))
      ) {
        setHistoryOpen(false);
      }
      if (
        modalHistoryOpen &&
        modalHistoryRef.current &&
        !modalHistoryRef.current.contains(target) &&
        !(target instanceof Element && target.closest('[data-history-sheet]'))
      ) {
        setModalHistoryOpen(false);
      }
    };
    document.addEventListener('click', handleDocClick);
    return () => document.removeEventListener('click', handleDocClick);
  }, [popoverOpen, historyOpen, modalHistoryOpen]);

  const saveRecentPlayer = (id: string, nickname: string) => {
    const cleanNick = nickname.trim() || 'ID verificado';
    setRecentPlayers((prev) => {
      const next = [{ id, nickname: cleanNick }, ...prev.filter((item) => item.id !== id)].slice(0, 3);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable
      }
      return next;
    });
  };

  const handleDeleteHistoryItem = (idToDelete: string) => {
    setRecentPlayers((prev) => {
      const next = prev.filter((item) => item.id !== idToDelete);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable
      }
      return next;
    });
  };

  const handlePlayerIdChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '');
    setPlayerId(digitsOnly);
    setEstadoMsg(null);
    setIdValido(false);
    setVerifiedNickname(null);
    if (verifiedId) {
      setVerifiedId('');
      setChannelHighlighted(false);
    }
  };

  const handlePlayerIdPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    const digitsOnly = pasted.replace(/\D/g, '');
    e.preventDefault();
    const input = e.currentTarget;
    const start = input.selectionStart ?? playerId.length;
    const end = input.selectionEnd ?? playerId.length;
    const nextValue = (playerId.slice(0, start) + digitsOnly + playerId.slice(end)).replace(/\D/g, '');
    setPlayerId(nextValue);
    setEstadoMsg(null);
    setIdValido(false);
    setVerifiedNickname(null);
    if (verifiedId) {
      setVerifiedId('');
      setChannelHighlighted(false);
    }
  };

  const mapRegionToServer = (regionId: string): string => {
    if (['AR', 'BO', 'CL', 'CO', 'EC', 'PE', 'PY', 'UY'].includes(regionId)) return 'SAC';
    return 'US';
  };

  const verifyPlayerId = async (targetUid?: string) => {
    const v = (targetUid ?? playerId).replace(/\D/g, '').trim();
    if (!v || v.length < 5) {
      setEstadoMsg({ text: 'ID de jugador inválido', type: 'invalido' });
      return;
    }

    setHistoryOpen(false);
    setIsVerifying(true);
    setEstadoMsg(null);

    const serverCode = mapRegionToServer(selectedRegion.id);
    const retryDelays = [500, 1000];
    let lastError = '';
    let lastStatus = 0;

    try {
      for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
        try {
          const res = await fetch(
            `/api/player?uid=${encodeURIComponent(v)}&server=${encodeURIComponent(serverCode)}`
          );
          lastStatus = res.status;
          const data = (await res.json().catch(() => null)) as {
            configured?: boolean;
            nickname?: string | null;
            error?: string;
          } | null;

          if (res.ok && data?.nickname && data.nickname.trim()) {
            const realNick = data.nickname.trim();
            setIdValido(true);
            setVerifiedId(v);
            setVerifiedNickname(realNick);
            saveRecentPlayer(v, realNick);
            void recordPlayerQuery(v, realNick, serverCode);
            setChannelHighlighted(true);
            setShowLoginModal(false);
            setModalHistoryOpen(false);
            setShowTicketsModal(true);
            return;
          }

          lastError = data?.error || '';
          if (res.status === 404) {
            break;
          }

          const shouldRetry =
            attempt < retryDelays.length &&
            (!data || res.status === 429 || res.status >= 500 || !res.ok);

          if (shouldRetry) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
            continue;
          }
          break;
        } catch {
          lastStatus = 0;
          lastError = 'network';
          if (attempt < retryDelays.length) {
            await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
            continue;
          }
        }
      }

      // If network/server was temporarily unreachable, reuse cached nickname for this exact UID if available
      if (lastStatus !== 404) {
        const cachedMatch = recentPlayers.find((p) => p.id === v && p.nickname && p.nickname !== 'ID verificado');
        if (cachedMatch) {
          setIdValido(true);
          setVerifiedId(v);
          setVerifiedNickname(cachedMatch.nickname);
          setChannelHighlighted(true);
          setShowLoginModal(false);
          setModalHistoryOpen(false);
          setShowTicketsModal(true);
          return;
        }
      }

      setIdValido(false);
      setVerifiedNickname(null);
      const isBusy =
        lastStatus === 429 ||
        /busy|wait|rate|limit|too many|try again|espera|segundos/i.test(lastError);
      const isNetworkErr = lastStatus === 0 || lastStatus >= 500;
      setEstadoMsg({
        text: isBusy
          ? 'Servidor ocupado, intenta de nuevo en unos segundos'
          : isNetworkErr
            ? 'Error de conexión al consultar el ID. Intenta de nuevo.'
            : 'ID de jugador inválido',
        type: 'invalido',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  const handleVerifyId = () => {
    verifyPlayerId();
  };

  const handleSelectHistoryPlayer = (item: RecentPlayer) => {
    setPlayerId(item.id);
    setHistoryOpen(false);
    setModalHistoryOpen(false);
    verifyPlayerId(item.id);
  };

  const handleConfirmLogout = () => {
    setShowLogoutModal(false);
    setVerifiedId('');
    setVerifiedNickname(null);
    setEstadoMsg(null);
    setPlayerId('');
    setIdValido(false);
    setSelectedPkg(DIAMOND_PACKAGES[0]);
    setChannelHighlighted(true);
    setPopoverOpen(false);
  };

  const handleSelectPackage = (pkg: PackageItem) => {
    setSelectedPkg(pkg);
    if (pkg.nombre) {
      setPopoverOpen(false);
    }
  };

  const handleBuyNow = () => {
    if (!idValido) {
      setHistoryOpen(false);
      setShowLoginModal(true);
      return;
    }
    if (!selectedPkg) return;

    setIsBuyingDelay(true);
    setTimeout(() => {
      setIsBuyingDelay(false);
      setPopoverOpen(false);
      setPaymentCancelled(false);
      setScreen('resumen');
    }, 1500);
  };

  const handleContinuePayment = () => {
    if (paypalLoadTimerRef.current !== null) {
      window.clearTimeout(paypalLoadTimerRef.current);
      paypalLoadTimerRef.current = null;
    }
    setPaymentCancelled(false);
    setIsCompletingPay(false);
    setIsPayPalLoading(true);
    setScreen('metodos');
    paypalLoadTimerRef.current = window.setTimeout(() => {
      paypalLoadTimerRef.current = null;
      setIsPayPalLoading(false);
    }, 3000);
  };

  const handleCancelPayment = () => {
    if (isCompletingPay) return;
    if (paypalLoadTimerRef.current !== null) {
      window.clearTimeout(paypalLoadTimerRef.current);
      paypalLoadTimerRef.current = null;
    }
    setIsPayPalLoading(false);
    setPaymentCancelled(true);
    setScreen('resumen');
  };

  const handleCompletePayment = () => {
    if (!selectedPkg || isCompletingPay) return;
    setSaldoPaypal((prev) => {
      const next = prev - selectedPkg.precio;
      const clamped = next < 0 ? 0 : next;
      try {
        localStorage.setItem(
          OWNER_CONFIG_KEY,
          JSON.stringify({ avatar: paypalAvatar, saldo: clamped, strike: strikethroughBalance })
        );
      } catch {
        // Storage unavailable
      }
      return clamped;
    });
    setIsCompletingPay(true);

    setTimeout(() => {
      const now = new Date();
      const fechaStr = `${now.toLocaleDateString('es-ES')} - ${now.toLocaleTimeString('es-ES')}`;
      setTxId(generateIdMov());
      setTxTime(fechaStr);
      if (verifiedId) {
        const addedPoints = selectedPkg.cant;
        setTopupEventById((prev) => {
          const existing = prev[verifiedId] ?? { points: 0, claimed: false };
          const next: TopupEventProgressMap = {
            ...prev,
            [verifiedId]: {
              ...existing,
              points: existing.points + addedPoints,
            },
          };
          try {
            localStorage.setItem(TOPUP_EVENT_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // Storage unavailable
          }
          return next;
        });
      }
      setIsCompletingPay(false);
      setScreen('loading-exito');
      setTimeout(() => {
        setScreen('exito');
      }, 3000);
    }, 2000);
  };

  const handleClaimLuckTicket = () => {
    if (!verifiedId) return;
    setTopupEventById((prev) => {
      const existing = prev[verifiedId] ?? { points: 0, claimed: false };
      const next: TopupEventProgressMap = {
        ...prev,
        [verifiedId]: {
          ...existing,
          claimed: true,
        },
      };
      try {
        localStorage.setItem(TOPUP_EVENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Storage unavailable
      }
      return next;
    });
  };

  const handleReturnHome = () => {
    setScreen('main');
    window.scrollTo(0, 0);
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(txId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  const hideTopBar = screen === 'loading-paypal';
  const isEN = selectedLang === 'EN';
  const getPkgName = (pkg: PackageItem) => (isEN && pkg.nombreEn ? pkg.nombreEn : pkg.nombre || '');
  const getPkgDesc = (pkg: PackageItem) => (isEN && pkg.descripcionEn ? pkg.descripcionEn : pkg.descripcion || '');
  const displayRegionName =
    selectedRegion.id === 'LATAM' && isEN ? 'Rest of LATAM' : selectedRegion.name;

  if (!authReady || !fbUser || !hasActiveAccess) {
    return (
      <>
        <AccessGate
          authReady={authReady}
          user={fbUser}
          profile={userProfile}
          authError={authError}
          blockReason={accessBlockReason}
          localDeviceLabel={localDevice.label}
          onSignIn={handleGoogleSignIn}
          onSignOut={handleGoogleSignOut}
        />
        <DevToolsGuard />
      </>
    );
  }

  return (
    <>
      <div
        className={`barra-superior-fija ${hideTopBar ? 'barra-oculta' : ''}`}
        id="barra-superior-global"
      >
        <div className="barra-contenido">
          <div className="flex min-w-0 items-center">
            <div className="hidden shrink-0 items-center sm:flex">
              <img
                src="/assets/garena_logo.png"
                alt="Garena"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div className="flex shrink-0 flex-col items-center justify-center sm:hidden">
              <img
                src="/assets/aistudio/GGGG_38340614.png"
                alt="Garena"
                className="h-[22px] w-auto object-contain"
              />
              <img
                src="/assets/aistudio/GARRRE_12fbd2f2.png"
                alt=""
                aria-hidden="true"
                className="mt-[2px] h-[9px] w-auto object-contain"
              />
            </div>
            <span className="mx-2.5 h-7 w-px shrink-0 bg-[#3a3a45] sm:mx-3 sm:h-4" />
            <span className="max-w-[112px] text-[12px] font-semibold leading-[1.2] text-white sm:max-w-none sm:whitespace-nowrap sm:text-[15px] sm:font-semibold">
              {selectedLang === 'EN' ? 'Official Topup Center' : 'Centro Oficial de Recargas'}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <button
              ref={regionButtonRef}
              type="button"
              onClick={() => setShowRegionModal((prev) => !prev)}
              className="flex h-[32px] cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#4a4a57] bg-[#32323d] px-2.5 text-[12px] font-medium text-[#e4e4e7] transition-colors hover:border-[#626273] hover:bg-[#3a3a47] sm:gap-2 sm:px-3 sm:text-[13px]"
            >
              <RegionFlag regionId={selectedRegion.id} className="h-3.5 w-4 shrink-0" />
              <span className="max-w-[95px] truncate sm:max-w-none">{displayRegionName}</span>
              <span className="h-3.5 w-px shrink-0 bg-[#565664]" aria-hidden="true" />
              <span>{selectedLang}</span>
              <svg
                width="1em"
                height="1em"
                viewBox="0 0 12 12"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="shrink-0 text-xs text-icon"
              >
                <g>
                  <path
                    id="Vector 490"
                    d="M8.86496 3H3.13504C2.2872 3 1.82405 3.98886 2.36682 4.64018L5.23178 8.07813C5.63157 8.55789 6.36843 8.55789 6.76822 8.07814L9.63318 4.64018C10.176 3.98886 9.7128 3 8.86496 3Z"
                    fill="currentColor"
                  />
                </g>
              </svg>
            </button>

            <button
              type="button"
              id="icono-usuario-barra"
              onClick={() => setShowAccountModal(true)}
              aria-label="Perfil y acceso"
              title="Dueño Moderator CRXZ"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-full border-none bg-[#464554] p-0 transition-opacity hover:opacity-85"
            >
              {idValido ? (
                <img src={ICONO_FF} alt="Usuario" className="h-full w-full object-cover" />
              ) : (
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-5 w-5 text-[#7b7a8a]"
                  aria-hidden="true"
                >
                  <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {screen === 'main' && (
        <div className="container" id="main-content">
          <BannerCarousel
            slides={isEN ? BANNER_SLIDES_EN : BANNER_SLIDES}
            activeIdx={activeBannerIdx}
            onChangeIdx={setActiveBannerIdx}
          />

          <div className="seleccionar-juego">
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[1] h-[26px] overflow-hidden">
              <svg
                viewBox="0 0 1440 26"
                preserveAspectRatio="none"
                className="h-full w-full"
                aria-hidden="true"
              >
                <path
                  d="M0 0 H1440 V26 H744 L722 6 H0 Z"
                  fill="#2a2b48"
                />
                <path
                  d="M0 0 H725 L746 21 H1440 V26 H744 L722 6 H0 Z"
                  fill="rgba(255,255,255,0.035)"
                />
              </svg>
            </div>
            <div className="seleccionar-juego-inner">
              <div className="seleccionar-juego-header">
                <h2 className="texto-seccion-juego">{isEN ? 'Game Selection' : 'Selección de Juego'}</h2>
              </div>
              <div className="juegos-grid">
                {[
                  {
                    id: 'freefire' as const,
                    name: 'Free Fire',
                    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/067/icon.png',
                  },
                  {
                    id: 'deltaforce' as const,
                    name: 'Delta Force',
                    img: 'https://cdn-gop.garenanow.com/gop/app/0000/100/151/icon.png',
                  },
                  {
                    id: 'mhoutlanders' as const,
                    name: 'Monster Hunter Outlanders',
                    img: '/assets/mh_outlanders_icon.png',
                  },
                ].map((game) => {
                  const isSelected = selectedGame === game.id;
                  return (
                    <button
                      key={game.id}
                      type="button"
                      className={`juego-btn ${isSelected ? 'seleccionado' : ''}`}
                      onClick={() => setSelectedGame(game.id)}
                    >
                      <div className="juego-icono-wrap">
                        <img src={game.img} alt={game.name} className="juego-icono" />
                        {isSelected && (
                          <div className="pointer-events-none absolute left-0 top-0 h-9 w-9">
                            <svg viewBox="0 0 36 36" className="h-full w-full">
                              <path d="M0 0H36L0 36V0Z" fill="#f0382e" />
                              <path
                                d="M6.5 12.5L9.8 15.8L16.5 9"
                                stroke="#ffffff"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                              />
                            </svg>
                          </div>
                        )}
                      </div>
                      <div className="juego-nombre">{game.name}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="main-content-body">
            <div
              className={`banner-juego-seleccionado ${selectedGame === 'freefire' ? 'visible' : ''}`}
              id="banner-freefire"
            >
            <div className="mb-5 lg:mb-[28px]">
              <div className="relative flex items-center overflow-hidden transition-all" id="app-banner">
                <div className="absolute h-full w-full bg-[#BDBDC5] bg-[url('https://assets.garena.com/gop/mshop/www/live/assets/FF-4470ba9b.jpg')] bg-cover bg-center rtl:-scale-x-100" />
                <div className="relative flex items-center p-4 lg:p-6">
                  <img
                    className="h-11 w-11 lg:h-[72px] lg:w-[72px]"
                    src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/icon.png"
                    alt="Free Fire"
                  />
                  <div className="ms-3 flex flex-col items-start lg:ms-5">
                    <h1 className="mb-1 text-base/none font-semibold text-white lg:text-2xl/none">
                      Free Fire
                    </h1>
                    <div className="flex items-center rounded border border-white/50 bg-black/[0.65] px-1.5 py-[5px] text-xs/none font-normal text-white lg:text-sm/none">
                      <svg
                        width="1em"
                        height="1em"
                        viewBox="0 0 80 80"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="me-1"
                      >
                        <path
                          d="M54.125 34.1211C55.2966 32.9495 55.2966 31.05 54.125 29.8784C52.9534 28.7069 51.0539 28.7069 49.8823 29.8784L38.0037 41.7571L32.125 35.8784C30.9534 34.7069 29.0539 34.7069 27.8823 35.8784C26.7108 37.05 26.7108 38.9495 27.8823 40.1211L35.8823 48.1211C37.0539 49.2926 38.9534 49.2926 40.125 48.1211L54.125 34.1211Z"
                          fill="currentColor"
                        />
                        <path
                          fillRule="evenodd"
                          clipRule="evenodd"
                          d="M43.4187 3.4715C41.2965 2.28554 38.711 2.28554 36.5889 3.4715L8.07673 19.4055C6.19794 20.4555 4.97252 22.4636 5.02506 24.7075C5.36979 39.43 10.1986 63.724 37.0183 76.9041C38.8951 77.8264 41.1125 77.8264 42.9893 76.9041C69.809 63.724 74.6377 39.43 74.9825 24.7075C75.035 22.4636 73.8096 20.4555 71.9308 19.4055L43.4187 3.4715ZM39.5159 8.7091C39.8191 8.53968 40.1885 8.53968 40.4916 8.7091L68.9826 24.6313C68.6493 38.3453 64.2154 59.7875 40.343 71.5192C40.135 71.6214 39.8725 71.6214 39.6646 71.5192C15.7921 59.7875 11.3583 38.3453 11.025 24.6313L39.5159 8.7091Z"
                          fill="currentColor"
                        />
                      </svg>
                      {isEN ? '100% Secure Payment' : 'Pago 100% seguro'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <TopupEventSection
              isEN={isEN}
              isLoggedIn={Boolean(idValido && verifiedId)}
              points={verifiedId ? (topupEventById[verifiedId]?.points ?? 0) : 0}
              claimed={verifiedId ? Boolean(topupEventById[verifiedId]?.claimed) : false}
              onClaim={handleClaimLuckTicket}
              onRequireLogin={() => {
                setHistoryOpen(false);
                setShowLoginModal(true);
              }}
            />

            <div className="mb-10 flex flex-col gap-6 empty:hidden">
              <div>
                <div className="mb-3 text-lg/none font-semibold text-text-title md:text-xl/none">
                  {isEN ? 'Special Events' : 'Eventos Especiales'}
                </div>
                <div className="relative grid grid-cols-1 gap-4 md:grid-cols-2">
                  <a
                    className="min-w-0"
                    href="/event/6?app=100067"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <div className="relative mb-3 w-full pt-[28.048%]">
                      <img
                        className="pointer-events-none absolute inset-0 block h-full w-full rounded-md object-cover"
                        src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/event/0000/000/256/special_event_revamp.png"
                        alt="¡LA RULETA DE LA SUERTE REGRESÓ!"
                      />
                    </div>
                    <div className="text-sm/none">
                      <div className="break-words text-sm/[22px] font-medium md:text-base/[22px]">
                        {isEN
                          ? "LUCKY WHEEL IS BACK! Don't forget to log in daily to receive a FREE spin!"
                          : '¡LA RULETA DE LA SUERTE REGRESÓ! No olvides iniciar sesión diariamente para recibir un giro GRATIS!'}
                      </div>
                    </div>
                  </a>
                </div>
              </div>
            </div>

            <div className="paso" id="seccion-paso-1">
              {!verifiedId ? (
                <div id="vista-ingreso-default">
                  <div className="mb-3 flex items-center gap-2 text-lg/none text-text-title md:text-xl/none">
                    <StepBadge num={1} />
                    <h2 className="font-semibold">{isEN ? 'Login' : 'Ingresar'}</h2>
                  </div>

                  <div className="relative w-full rounded-md bg-bg-account p-4 outline outline-1 -outline-offset-1 outline-line dark:outline-none md:max-w-[500px]">
                    <div id="formulario-ingreso">
                      <form
                        className="mb-4"
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleVerifyId();
                        }}
                      >
                        <label
                          className="mb-2 flex items-center gap-1 text-[15px]/4 font-semibold text-text-title"
                          htmlFor="player-id"
                        >
                          {isEN ? 'Player ID' : 'ID de jugador'}
                          <button
                            type="button"
                            onClick={() => setShowIdHelpModal(true)}
                            className="cursor-pointer rounded-full border-none bg-transparent p-0 text-sm outline-none transition-opacity hover:opacity-75"
                            aria-label={isEN ? 'Player ID help' : 'Ayuda ID de jugador'}
                          >
                            <QuestionIcon />
                          </button>
                        </label>

                        <div ref={historyContainerRef} className="relative">
                          <div className="flex items-stretch">
                            <div className="relative grow">
                              <input
                                ref={idInputRef}
                                id="player-id"
                                className={`form-input h-full w-full rounded-l-md border border-r-0 bg-bg-unselected px-4 font-['Inter'] text-[16px] font-medium tracking-[0.015em] text-[#d7d7d9] placeholder:font-['Plus_Jakarta_Sans'] placeholder:font-normal placeholder:text-[#9c9ca6] shadow-none outline-none ltr:pr-[46px] rtl:pl-[46px] ${
                                  estadoMsg?.type === 'invalido'
                                    ? 'border-[#e4372e]'
                                    : 'border-[#3f3f4e]'
                                }`}
                                type="text"
                                inputMode="numeric"
                                autoComplete="off"
                                placeholder={isEN ? 'Please enter player ID here.' : 'Introduce el ID del jugador aquí.'}
                                value={playerId}
                                onChange={handlePlayerIdChange}
                                onPaste={handlePlayerIdPaste}
                              />
                              <button
                                className="absolute end-4 top-1/2 block -translate-y-1/2 cursor-pointer text-lg text-text-secondary transition-all hover:opacity-70"
                                type="button"
                                aria-label="Historial de ID"
                                aria-expanded={historyOpen}
                                onClick={() => setHistoryOpen((o) => !o)}
                              >
                                <svg
                                  width="1em"
                                  height="1em"
                                  viewBox="0 0 80 80"
                                  fill="none"
                                  xmlns="http://www.w3.org/2000/svg"
                                  className={`transition-transform duration-150 ${historyOpen ? 'rotate-180' : ''}`}
                                >
                                  <path
                                    fillRule="evenodd"
                                    clipRule="evenodd"
                                    d="M17.1716 28.1716C18.7337 26.6095 21.2663 26.6095 22.8284 28.1716L40 45.3431L57.1716 28.1716C58.7337 26.6095 61.2663 26.6095 62.8284 28.1716C64.3905 29.7337 64.3905 32.2663 62.8284 33.8284L42.8284 53.8284C41.2663 55.3905 38.7337 55.3905 37.1716 53.8284L17.1716 33.8284C15.6095 32.2663 15.6095 29.7337 17.1716 28.1716Z"
                                    fill="currentColor"
                                  />
                                </svg>
                              </button>

                              <PlayerHistoryDropdown
                                open={historyOpen}
                                isEN={isEN}
                                iconSrc={ICONO_FF}
                                items={recentPlayers}
                                onSelect={handleSelectHistoryPlayer}
                                onDelete={handleDeleteHistoryItem}
                                onClose={() => setHistoryOpen(false)}
                                dropdownId="historial-ids-dropdown"
                              />
                            </div>
                            <button
                              id="btn-verificar"
                              className={`shrink-0 rounded-r-md border-none px-5 py-[15px] text-sm/none font-semibold shadow-none outline-none transition-colors ${
                                isVerifying
                                  ? 'cursor-wait bg-[#414149] text-[#9c9ca6]'
                                  : 'cursor-pointer bg-primary-red text-white hover:bg-primary-red-hover'
                              }`}
                              type="button"
                              disabled={isVerifying}
                              onClick={handleVerifyId}
                            >
                              {isEN ? 'Login' : 'Iniciar Sesión'}
                            </button>
                          </div>
                          {estadoMsg && (
                            <p id="estado" className="mt-2 text-[13px] font-medium text-[#e4372e]">
                              {estadoMsg.text}
                            </p>
                          )}
                        </div>
                      </form>
                    </div>

                    <div id="contenedor-redes">
                      <div className="flex flex-col items-center justify-between gap-3 text-xs/normal text-text-secondary md:text-sm/[22px]">
                        <div className="flex w-full items-center gap-3 text-center">
                          <span className="h-px flex-1 bg-[#3d3d46]" />
                          <span className="shrink-0 font-normal">{isEN ? 'Or login with an account' : 'O ingresa con una cuenta'}</span>
                          <span className="h-px flex-1 bg-[#3d3d46]" />
                        </div>
                        <SocialLoginIcons />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div id="vista-ingreso-verificado">
                  <div className="group w-full md:max-w-[500px]">
                    <div className="mb-3 flex items-center gap-2 text-lg/none text-text-title md:text-xl/none">
                      <StepBadge num={1} />
                      <span className="font-semibold">{isEN ? 'Account' : 'Cuenta'}</span>

                      <button
                        type="button"
                        id="btn-abrir-modal-salir"
                        onClick={() => setShowLogoutModal(true)}
                        className="ms-auto flex cursor-pointer items-center text-sm/none text-[#e53e3e] transition-opacity hover:opacity-70"
                      >
                        <svg
                          width="1em"
                          height="1em"
                          viewBox="0 0 80 80"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          className="me-1"
                        >
                          <path
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M53.048 11.8069C51.8367 10.6764 49.9383 10.7418 48.8078 11.953C47.6773 13.1643 47.7428 15.0626 48.954 16.1932L58.3898 25H14.0007C12.3439 25 11.0007 26.3432 11.0007 28C11.0007 29.6569 12.3439 31 14.0007 31H66.0007C67.233 31 68.3399 30.2465 68.7917 29.1001C69.2436 27.9538 68.9485 26.6476 68.0477 25.8069L53.048 11.8069ZM26.9539 68.1932C28.1652 69.3237 30.0636 69.2582 31.1941 68.0469C32.3245 66.8356 32.259 64.9373 31.0477 63.8068L21.6114 55H66.0001C67.657 55 69.0001 53.6569 69.0001 52C69.0001 50.3432 67.657 49 66.0001 49H14.0001C12.7679 49 11.6609 49.7535 11.2091 50.8999C10.7572 52.0464 11.0524 53.3525 11.9532 54.1932L26.9539 68.1932Z"
                            fill="currentColor"
                          />
                        </svg>
                        {isEN ? 'Log out' : 'Salir'}
                      </button>
                    </div>

                    <div>
                      <div className="relative flex items-center rounded-md bg-bg-account px-4 py-3">
                        <div className="me-3.5 h-10 w-10 shrink-0 overflow-hidden rounded-full">
                          <img
                            className="block h-full w-full object-cover"
                            src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/icon.png"
                            alt="Free Fire"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-[15px] font-bold leading-snug text-white md:text-base" id="nombre-verificado-texto">
                            {verifiedNickname
                              ? `${isEN ? 'Username' : 'Nombre de usuario'}: ${verifiedNickname}`
                              : isEN
                                ? 'Verified ID'
                                : 'ID verificado'}
                          </div>
                          <div className="mt-1 text-xs/none font-semibold text-text-secondary">
                            {isEN ? 'Player ID:' : 'ID de jugador:'} <span id="id-verificado-texto" className="id-verificado font-['Inter'] font-semibold tracking-normal text-gray-200">{verifiedId}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="paso">
              <div className="paso-header mb-[15px]">
                <div className="paso-header-left">
                  <StepBadge num={2} />
                  <h2 className="texto-paso">{isEN ? 'Select Amount' : 'Monto de recarga'}</h2>
                </div>
              </div>

              <div className="mb-6 flex gap-3" role="tablist" aria-orientation="horizontal">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'compra'}
                  onClick={() => setActiveTab('compra')}
                  className={
                    activeTab === 'compra'
                      ? 'min-w-[72px] rounded-full bg-bg-selected px-3 py-2 text-sm/none font-semibold text-white outline outline-2 -outline-offset-2 outline-primary-red'
                      : 'min-w-[72px] rounded-full bg-bg-unselected px-3 py-2 text-sm/none font-semibold text-white outline outline-1 -outline-offset-1 outline-box-border transition-colors hover:bg-bg-selected'
                  }
                >
                  {isEN ? 'Purchase' : 'Compra'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'canjear'}
                  onClick={() => setActiveTab('canjear')}
                  className={
                    activeTab === 'canjear'
                      ? 'min-w-[72px] rounded-full bg-bg-selected px-3 py-2 text-sm/none font-semibold text-white outline outline-2 -outline-offset-2 outline-primary-red'
                      : 'min-w-[72px] rounded-full bg-bg-unselected px-3 py-2 text-sm/none font-semibold text-white outline outline-1 -outline-offset-1 outline-box-border transition-colors hover:bg-bg-selected'
                  }
                >
                  {isEN ? 'Redeem' : 'Canjear Código'}
                </button>
              </div>

              {activeTab === 'compra' ? (
                <>
                  <div className="packages-grid">
                    {DIAMOND_PACKAGES.map((pkg) => (
                      <button
                        key={pkg.id}
                        type="button"
                        className={`package-btn ${selectedPkg?.id === pkg.id ? 'selected' : ''}`}
                        onClick={() => handleSelectPackage(pkg)}
                      >
                        <div className="paquete-inner">
                          <div className="paquete-inner-flex">
                            <img className="diamante-img" src={URL_DIAMANTE} alt="Diamond" />
                            <span className="cantidad font-['Inter'] font-semibold tracking-normal text-gray-200">{pkg.cant.toLocaleString('en-US')}</span>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>

                  <div className="mb-3 mt-8 text-lg/none font-semibold text-text-title md:text-xl/none">
                    {isEN ? 'Special Deals' : 'Ofertas especiales'}
                  </div>
                  <div className="mb-8 grid grid-cols-2 gap-2.5 md:grid-cols-4 md:gap-4">
                    {SPECIAL_OFFERS.map((offer) => (
                      <button
                        key={offer.id}
                        type="button"
                        className={`package-btn relative w-full ${selectedPkg?.id === offer.id ? 'selected' : ''}`}
                        onClick={() => handleSelectPackage(offer)}
                      >
                        <div className="group peer relative flex h-full cursor-pointer flex-col items-center rounded-md bg-bg-unselected p-1.5 pb-2 outline outline-1 -outline-offset-1 outline-box-border transition-all">
                          <div className="relative mb-2 w-full overflow-hidden pt-[56.25%]">
                            <img
                              className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                              src={offer.img}
                              alt={getPkgName(offer)}
                            />
                          </div>
                          <div className="flex w-full items-center justify-center gap-1 px-1">
                            <div className="line-clamp-2 text-center text-sm/[18px] font-semibold">
                              {getPkgName(offer)}
                            </div>
                            <div className="flex text-[#e53e3e]">
                              <span
                                role="button"
                                tabIndex={0}
                                aria-label={`Información de ${offer.nombre}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setOfferInfoModal(offer);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setOfferInfoModal(offer);
                                  }
                                }}
                                className="relative flex cursor-pointer transition-opacity hover:opacity-80"
                              >
                                <svg
                                  width="1em"
                                  height="1em"
                                  viewBox="0 0 80 80"
                                  fill="none"
                                  xmlns="http://www.w3.org/2000/svg"
                                  className="relative z-[1] shrink-0 text-sm/none"
                                >
                                  <path
                                    d="M44 26C44 23.7909 42.2091 22 40 22C37.7909 22 36 23.7909 36 26C36 28.2091 37.7909 30 40 30C42.2091 30 44 28.2091 44 26Z"
                                    fill="currentColor"
                                  />
                                  <path
                                    d="M43 54C43 55.6569 41.6569 57 40 57C38.3431 57 37 55.6569 37 54V37C37 35.3431 38.3431 34 40 34C41.6569 34 43 35.3431 43 37V54Z"
                                    fill="currentColor"
                                  />
                                  <path
                                    fillRule="evenodd"
                                    clipRule="evenodd"
                                    d="M5 25C5 13.9543 13.9543 5 25 5H55C66.0457 5 75 13.9543 75 25V55C75 66.0457 66.0457 75 55 75H25C13.9543 75 5 66.0457 5 55V25ZM25 11H55C62.732 11 69 17.268 69 25V55C69 62.732 62.732 69 55 69H25C17.268 69 11 62.732 11 55V25C11 17.268 17.268 11 25 11Z"
                                    fill="currentColor"
                                  />
                                </svg>
                                <span className="absolute inset-0 -m-1.5" />
                              </span>
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="relative rounded-md border border-[#343440] bg-[#1e1e28] px-5 py-6 md:px-7 md:py-7">
                  {/* PROMO tag */}
                  <div className="absolute right-2.5 top-2.5 overflow-hidden rounded-[3px]">
                    <div className="flex text-2xs/none font-bold uppercase">
                      <div className="flex items-center gap-1 bg-bg-tag-promo p-0.5 pe-1.5 text-white">
                        <img
                          className="h-3 w-3 rounded-sm bg-white object-contain p-0.5"
                          src={URL_DIAMANTE}
                          alt="Promo"
                        />
                        PROMO
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-8 md:grid-cols-2 md:gap-10">
                    {/* Left column: Garena voucher card + login or code input */}
                    <div className="flex flex-col">
                      <div className="flex items-center gap-3">
                        <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center overflow-hidden rounded-md bg-white md:h-[52px] md:w-[52px]">
                          <img
                            className="h-[40px] w-[40px] object-contain md:h-[48px] md:w-[48px]"
                            src="https://cdn-gop.garenanow.com/webmain/static/payment_center/co/menu/co_gppc_mb_v1.png"
                            alt="Cartão pré-pago Garena"
                          />
                        </div>
                        <span className="text-[15px] font-semibold text-white md:text-[16px]">
                          Cartão pré-pago Garena
                        </span>
                      </div>

                      <div className="mt-2.5 text-[12.5px] text-[#9c9ca6]">
                        Resgatar o código do seu voucher
                      </div>

                      {!idValido ? (
                        <button
                          type="button"
                          onClick={() => {
                            setHistoryOpen(false);
                            setShowLoginModal(true);
                          }}
                          className="mt-5 h-[44px] w-full cursor-pointer rounded-md border-none bg-[#e53e3e] text-[15px] font-bold text-white transition-colors hover:bg-[#c53030]"
                        >
                          {isEN ? 'Log In' : 'Iniciar Sesión'}
                        </button>
                      ) : (
                        <div className="mt-5">
                          <label
                            htmlFor="redeem-voucher-input"
                            className="mb-2 block text-[14px] font-semibold text-white"
                          >
                            {isEN ? 'Enter the code to get started' : 'Ingresa el código para empezar'}
                          </label>
                          <input
                            id="redeem-voucher-input"
                            type="text"
                            autoComplete="off"
                            value={redeemCode}
                            onChange={(e) => {
                              setRedeemCode(e.target.value);
                              if (redeemFeedback) setRedeemFeedback(null);
                            }}
                            placeholder={isEN ? 'Digital code or pin' : 'Código o pin digital'}
                            className="h-[44px] w-full rounded-md border border-[#3f3f4e] bg-[#2e2e3a] px-3.5 font-['Inter'] text-[14px] text-white placeholder:font-['Plus_Jakarta_Sans'] placeholder:text-[#868694] outline-none transition-colors focus:border-[#5b5b6d]"
                          />
                          {redeemFeedback && (
                            <p className="mt-2 text-[12.5px] font-medium text-[#ff6b77]">
                              {redeemFeedback}
                            </p>
                          )}
                          <button
                            type="button"
                            disabled={!redeemCode.trim()}
                            onClick={() => {
                              if (!redeemCode.trim()) return;
                              setRedeemFeedback(
                                isEN
                                  ? 'Invalid or already redeemed voucher code.'
                                  : 'Código o pin digital inválido o ya canjeado.'
                              );
                            }}
                            className={`mt-5 h-[44px] w-full rounded-md border-none text-[15px] font-bold transition-colors ${
                              redeemCode.trim()
                                ? 'cursor-pointer bg-[#e53e3e] text-white hover:bg-[#c53030]'
                                : 'cursor-not-allowed bg-[#6d2d30] text-[#b4898b]'
                            }`}
                          >
                            {isEN ? 'Confirm' : 'Confirmar'}
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Right column: Diamond denominations & bonus list */}
                    <div className="flex flex-col gap-8 md:gap-9 md:pt-7 md:pb-4 md:pr-6">
                      {DIAMOND_PACKAGES.map((pkg) => {
                        const redeemBonus = Math.round(pkg.cant * 0.05);
                        return (
                          <div
                            key={`redeem-${pkg.id}`}
                            className="flex items-center justify-between gap-4"
                          >
                            <div className="flex items-center gap-4">
                              <img
                                src={URL_DIAMANTE}
                                alt="Diamond"
                                className="h-7 w-7 shrink-0 object-contain"
                              />
                              <div className="flex flex-col gap-1">
                                <span className="font-['Inter'] text-[15px] font-semibold leading-snug text-white">
                                  {pkg.cant.toLocaleString('en-US')} Diamond
                                </span>
                                <span className="font-['Inter'] text-[13px] font-semibold leading-snug text-[#ff7a00]">
                                  + Bonus General {redeemBonus.toLocaleString('en-US')}
                                </span>
                              </div>
                            </div>
                            <span className="shrink-0 font-['Inter'] text-[14px] font-semibold text-white">
                              US$ {pkg.precio.toFixed(2)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {activeTab === 'compra' && (
            <div className="paso pb-10">
              <div className="flex flex-col" role="radiogroup">
                <div
                  id="channel-section"
                  className="mb-3 flex scroll-mt-36 items-center gap-2 text-lg/none font-semibold text-text-title md:text-xl/none"
                >
                  <StepBadge num={3} />
                  <div>{isEN ? 'Payment Method' : 'Método de pago'}</div>
                </div>
                <div className="mb-4 text-xs/normal text-text-secondary">
                  <svg
                    width="1em"
                    height="1em"
                    viewBox="0 0 80 80"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    className="me-1 inline-block align-middle text-base/none"
                  >
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M9 18C9 11.9249 13.9249 7 20 7H60C66.0751 7 71 11.9249 71 18V62C71 68.0751 66.0751 73 60 73H20C13.9249 73 9 68.0751 9 62V18ZM20 13C17.2386 13 15 15.2386 15 18V62C15 64.7614 17.2386 67 20 67H60C62.7614 67 65 64.7614 65 62V18C65 15.2386 62.7614 13 60 13H20ZM23 31C23 29.3431 24.3431 28 26 28H54C55.6569 28 57 29.3431 57 31C57 32.6569 55.6569 34 54 34H26C24.3431 34 23 32.6569 23 31ZM26 46C24.3431 46 23 47.3431 23 49C23 50.6569 24.3431 52 26 52H42C43.6569 52 45 50.6569 45 49C45 47.3431 43.6569 46 42 46H26Z"
                      fill="currentColor"
                    />
                  </svg>
                  <span className="font-normal">
                    {isEN
                      ? 'You can use your credit card or PayPal account to top up'
                      : 'Puedes usar tu tarjeta de crédito o tu cuenta de PayPal para recargar'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4">
                  <div id="channel-299001" className="relative scroll-mt-40">
                    <div
                      className={`group peer relative flex h-full min-h-[80px] cursor-pointer items-center gap-1 rounded-md bg-bg-unselected px-2.5 py-4 outline outline-1 -outline-offset-1 outline-box-border md:gap-3 md:p-3 md:py-2 ${
                        channelHighlighted ? 'paquete-seleccionado' : ''
                      }`}
                      role="radio"
                      aria-checked="true"
                      tabIndex={0}
                    >
                      <div className="flex w-14 shrink-0 flex-col items-center gap-0.5 md:w-16">
                        <img
                          className="pointer-events-none h-14 w-14 object-contain object-left rtl:object-right"
                          src="https://cdn-gop.garenanow.com/gop/static/channel/0000/299/001/icon.png"
                          alt="PayPal"
                          loading="lazy"
                        />
                      </div>
                      <div className="flex w-full flex-col flex-wrap justify-center gap-x-0.5 gap-y-1 py-2 text-base/none font-semibold tracking-tighter max-[370px]:text-sm/none sm:tracking-normal md:gap-y-2 md:py-3 md:text-lg/none">
                        <div className={`flex flex-wrap gap-x-0.5 gap-y-1 whitespace-nowrap md:flex-col ${isSpecialOffer ? '' : 'mb-1.5'}`}>
                          <span className="inline-flex items-center font-['Inter'] font-semibold tracking-normal text-gray-200" id="monto-paypal-num">
                            {fmt(precioActual)}
                          </span>
                        </div>
                        {!isSpecialOffer && (
                          <div className="flex flex-wrap gap-y-1 empty:hidden md:gap-y-2">
                            <img
                              className="me-1 h-3 w-3 object-contain md:h-4 md:w-4"
                              src={URL_DIAMANTE}
                              alt="Diamond"
                            />
                            <span className="me-1 font-['Inter'] text-xs/none font-semibold tracking-normal text-gray-200 md:text-base/none" id="lbl-base-paypal">
                              {baseCant.toLocaleString('en-US')}
                            </span>
                            <span
                              className="inline-flex items-center font-['Inter'] text-xs/none font-semibold tracking-normal text-bonus md:text-base/none"
                              id="lbl-bonus-paypal"
                            >
                              + {bonus.toLocaleString('en-US')}
                            </span>
                          </div>
                        )}
                      </div>
                      {!isSpecialOffer && (
                        <div className="absolute end-[3px] top-[3px] overflow-hidden rounded-[3px]">
                          <div className="flex text-2xs/none font-bold uppercase">
                            <div className="flex items-center gap-1 bg-bg-tag-promo p-0.5 pe-1 text-white">
                              <img
                                className="h-3 w-3 rounded-sm bg-white object-contain p-0.5"
                                src={URL_DIAMANTE}
                                alt="Promo"
                              />
                              PROMO
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
            )}
          </div>
          </div>

          {activeTab === 'compra' && selectedPkg && (
            <div
              className={`sticky-comprar ${!isSpecialOffer && popoverOpen ? 'max-md:!border-t-0' : ''}`}
              id="sticky-comprar"
            >
              <div className="contenido-comprar">
                <div className="mx-auto flex w-full items-center justify-between gap-4 px-5 py-3.5 md:justify-end md:gap-6">
                  <div className="flex flex-1 flex-col md:flex-none md:items-end">
                    {!isSpecialOffer && popoverOpen && (
                      <div
                        ref={popoverPanelRef}
                        id="headlessui-popover-panel-:r1k:"
                        onMouseEnter={openPopover}
                        onMouseLeave={scheduleClosePopover}
                        className="absolute bottom-full flex flex-col gap-3 border-t border-[#272730] bg-[#1b1b25] p-4 max-md:inset-x-0 md:mb-0.5 md:w-[390px] md:gap-4 md:rounded-lg md:border md:border-[#393943] md:bg-[#2e2e39] md:shadow-[0_9px_28px_8px_rgba(0,0,0,0.05)]"
                      >
                        <div className="flex items-start justify-between gap-2 text-sm/[18px] font-bold text-text-title md:text-base/[22px]">
                          <span className="shrink-0">{isEN ? 'Total amount' : 'Monto total'}</span>
                          <span className="inline-flex items-center">
                            <img className="me-1.5 h-4 w-4 object-contain" src={URL_DIAMANTE} alt="Diamond" />
                            <span id="lbl-total-diamantes" className="font-['Inter'] font-semibold tracking-normal text-gray-200">{totalDiamantes.toLocaleString('en-US')}</span>
                          </span>
                        </div>
                        <div>
                          <ul className="flex flex-col gap-3 rounded-[5px] border border-[#32323c] bg-[#272731] p-3 text-xs/[14px] font-medium text-[#e2e2e8] md:text-sm/[18px]">
                            <li className="flex items-start justify-between gap-2">
                              <div>{isEN ? 'Base Price' : 'Precio inicial'}</div>
                              <div className="text-end font-['Inter'] font-semibold tracking-normal text-gray-200">
                                <div className="flex items-center gap-1">
                                  <img className="h-3 w-3 shrink-0 object-contain" src={URL_DIAMANTE} alt="Diamond" />
                                  <div id="lbl-base-paypal-resumen">{baseCant.toLocaleString('en-US')}</div>
                                </div>
                              </div>
                            </li>
                            <li className="flex items-start justify-between gap-2">
                              <div>{isEN ? '+ General Bonus' : '+ Bonus General'}</div>
                              <div className="text-end font-['Inter'] font-semibold tracking-normal text-gray-200">
                                <div className="flex items-center gap-1">
                                  <img className="h-3 w-3 shrink-0 object-contain" src={URL_DIAMANTE} alt="Diamond" />
                                  <div id="lbl-total-bonus">{bonus.toLocaleString('en-US')}</div>
                                </div>
                              </div>
                            </li>
                          </ul>
                        </div>
                      </div>
                    )}

                    {isSpecialOffer ? (
                      <div
                        className="truncate text-sm/[18px] font-bold text-white md:text-base/[20px]"
                        id="lbl-oferta-sticky"
                      >
                        {getPkgName(selectedPkg)}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1 text-sm/[18px] font-bold md:flex-nowrap md:text-end md:text-base/[18px]">
                        <img className="h-4 w-4 object-contain" src={URL_DIAMANTE} alt="Diamond" />
                        <span dir="ltr" id="lbl-base-sticky" className="font-['Inter'] font-semibold tracking-normal text-gray-200">
                          {baseCant.toLocaleString('en-US')}
                        </span>
                        <span className="whitespace-nowrap font-['Inter'] font-semibold tracking-normal text-gray-200" id="lbl-bonus-sticky">
                          + {bonus.toLocaleString('en-US')}
                        </span>
                        <button
                          ref={popoverBtnRef}
                          type="button"
                          aria-expanded={popoverOpen}
                          onMouseEnter={openPopover}
                          onMouseLeave={scheduleClosePopover}
                          onClick={() => setPopoverOpen((o) => !o)}
                          className="cursor-pointer rounded-full bg-icon-bottom-bar text-lg transition-all hover:opacity-70"
                          aria-label="Ver detalles"
                        >
                          <svg
                            width="1em"
                            height="1em"
                            viewBox="0 0 18 18"
                            fill="none"
                            xmlns="http://www.w3.org/2000/svg"
                            className={`text-icon transition-transform ${popoverOpen ? 'rotate-180' : ''}`}
                          >
                            <path
                              d="M11.25 9.96484L9 7.71484L6.75 9.96484"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          </svg>
                        </button>
                      </div>
                    )}
                    <div className="mt-2 flex items-center gap-1 text-sm/none empty:hidden md:text-end md:text-base/none">
                      <span className="font-medium">Total:</span>
                      <span className="flex items-center font-['Inter'] font-semibold tracking-normal text-[#e53e3e]" id="valor-total">
                        {fmt(precioActual)}
                      </span>
                    </div>
                  </div>

                  <button
                    id="comprar-ahora-btn"
                    type="button"
                    disabled={isBuyingDelay}
                    onClick={handleBuyNow}
                    className={`inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border-none bg-primary-red px-6 py-1 text-center text-base font-bold leading-none text-white transition-colors hover:bg-primary-red-hover ${
                      isBuyingDelay ? 'pointer-events-none opacity-70' : ''
                    }`}
                  >
                    <span className="h-[18px] w-[18px] text-lg">
                      <svg width="1em" height="1em" viewBox="0 0 80 80" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                          d="M54.125 34.1211C55.2966 32.9495 55.2966 31.05 54.125 29.8784C52.9534 28.7069 51.0539 28.7069 49.8823 29.8784L38.0037 41.7571L32.125 35.8784C30.9534 34.7069 29.0539 34.7069 27.8823 35.8784C26.7108 37.05 26.7108 38.9495 27.8823 40.1211L35.8823 48.1211C37.0539 49.2926 38.9534 49.2926 40.125 48.1211L54.125 34.1211Z"
                          fill="currentColor"
                        />
                        <path
                          fillRule="evenodd"
                          clipRule="evenodd"
                          d="M43.4187 3.4715C41.2965 2.28554 38.711 2.28554 36.5889 3.4715L8.07673 19.4055C6.19794 20.4555 4.97252 22.4636 5.02506 24.7075C5.36979 39.43 10.1986 63.724 37.0183 76.9041C38.8951 77.8264 41.1125 77.8264 42.9893 76.9041C69.809 63.724 74.6377 39.43 74.9825 24.7075C75.035 22.4636 73.8096 20.4555 71.9308 19.4055L43.4187 3.4715ZM39.5159 8.7091C39.8191 8.53968 40.1885 8.53968 40.4916 8.7091L68.9826 24.6313C68.6493 38.3453 64.2154 59.7875 40.343 71.5192C40.135 71.6214 39.8725 71.6214 39.6646 71.5192C15.7921 59.7875 11.3583 38.3453 11.025 24.6313L39.5159 8.7091Z"
                          fill="currentColor"
                        />
                      </svg>
                    </span>
                    {isEN ? 'Proceed to Payment' : 'Comprar ahora'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <footer className="w-full bg-[#1b1b25] px-5 pb-6 pt-2 text-xs font-normal leading-relaxed text-[#9a9aa8]">
            <div className="mx-auto flex w-full max-w-[1020px] flex-col items-center justify-between gap-2 border-t border-[#2c2c38] pt-5 md:flex-row">
              <div className="font-normal">
                {isEN
                  ? '© Garena Online. All rights reserved.'
                  : '© Garena Online. Todos los derechos reservados.'}
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 font-normal">
                <a href="#preguntas" onClick={(e) => e.preventDefault()} className="text-[#9a9aa8] no-underline transition-colors hover:text-white">
                  {isEN ? 'FAQ' : 'Preguntas'}
                </a>
                <span className="text-[#4a4a55]">|</span>
                <a href="#ayuda" onClick={(e) => e.preventDefault()} className="text-[#9a9aa8] no-underline transition-colors hover:text-white">
                  Help Center
                </a>
                <span className="text-[#4a4a55]">|</span>
                <a
                  href="#terminos"
                  onClick={(e) => {
                    e.preventDefault();
                    setShowTermsPage(true);
                  }}
                  className="text-[#9a9aa8] no-underline transition-colors hover:text-white"
                >
                  {isEN ? 'Terms and Conditions' : 'Términos y Condiciones'}
                </a>
                <span className="text-[#4a4a55]">|</span>
                <a href="#privacidad" onClick={(e) => e.preventDefault()} className="text-[#9a9aa8] no-underline transition-colors hover:text-white">
                  {isEN ? 'Privacy Policy' : 'Política de privacidad'}
                </a>
              </div>
            </div>
          </footer>
        </div>
      )}

      {showTicketsModal && (
        <div
          className="modal-bienvenida"
          id="modalTickets"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowTicketsModal(false);
          }}
        >
          <div className="modal-caja w-full max-w-[420px]" id="popup-1">
            <div className="relative w-full pt-[79.8%]">
              <a className="absolute inset-0 block" href="#evento-6" onClick={(e) => e.preventDefault()}>
                <img
                  className="pointer-events-none h-full w-full object-cover"
                  src="https://cdn-gop.garenanow.com/gop/app/0000/100/067/event/0000/000/256/popup.png"
                  alt="Conjunto Asesino de la Oscuridad"
                />
              </a>
              <button
                id="cerrar-popup-1"
                type="button"
                onClick={() => setShowTicketsModal(false)}
                className="absolute end-2 top-2 z-10 cursor-pointer rounded-full border border-white bg-black/80 p-1 text-xl text-white"
                aria-label="Cerrar"
              >
                <svg width="1em" height="1em" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M7.83644 6.56341C7.48497 6.21194 6.91512 6.21194 6.56365 6.56341C6.21218 6.91488 6.21218 7.48473 6.56365 7.8362L10.7273 11.9998L6.56366 16.1634C6.21218 16.5149 6.21218 17.0847 6.56366 17.4362C6.91513 17.7877 7.48498 17.7877 7.83645 17.4362L12 13.2726L16.1637 17.4362C16.5151 17.7877 17.085 17.7877 17.4364 17.4362C17.7879 17.0847 17.7879 16.5149 17.4364 16.1634L13.2728 11.9998L17.4364 7.8362C17.7879 7.48473 17.7879 6.91488 17.4364 6.56341C17.085 6.21194 16.5151 6.21194 16.1637 6.56341L12 10.727L7.83644 6.56341Z"
                    fill="currentColor"
                  />
                </svg>
              </button>
            </div>
          </div>
        </div>
      )}

      {(screen === 'resumen' || screen === 'metodos' || screen === 'loading-exito') && selectedPkg && (
        <div className="screen screen-resumen" id="pantalla-resumen">
          <div className="relative z-[2] flex min-h-[calc(100vh-56px)] w-full flex-col items-center md:px-4 md:pt-8">
            <div className="w-full overflow-hidden bg-[#181822] md:max-w-[680px] md:rounded-xl md:border md:border-[#2a2a36] md:shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
              <div className="relative h-[132px] w-full bg-[url('https://assets.garena.com/gop/mshop/www/live/assets/FF-f997537d.jpg')] bg-cover bg-center sm:h-[164px]">
                <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-black/25 to-[#181822]/90" />
                <button
                  id="btn-regresar"
                  type="button"
                  disabled={screen === 'loading-exito'}
                  onClick={() => setScreen('main')}
                  className="absolute left-4 top-3.5 z-[2] inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/50 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/70 disabled:opacity-60 sm:text-sm"
                >
                  <span>❮</span>
                  <span>{isEN ? 'Back' : 'Regresar'}</span>
                </button>
              </div>

              <div className="relative z-[2] -mt-11 flex justify-center">
                <div className="h-[82px] w-[82px] overflow-hidden rounded-xl border border-white/25 bg-[#181822] shadow-lg">
                  <img src={ICONO_FF} alt="Free Fire" className="h-full w-full object-cover" />
                </div>
              </div>

              <h2 className="mb-6 mt-3.5 text-center text-[24px] font-bold text-white">Free Fire</h2>

              <div className="px-6 pb-6 sm:px-8">
                {isSpecialOffer ? (
                  <div className="mb-4 flex items-center justify-between gap-4 text-[15px]">
                    <span className="shrink-0 text-[#c8c8d4]">{isEN ? 'Total amount' : 'Monto total'}</span>
                    <span className="text-right font-semibold text-white" id="resumen-cant-total">
                      {getPkgName(selectedPkg)}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="mb-3 flex items-center justify-between text-[15px]">
                      <span className="text-[#c8c8d4]">{isEN ? 'Total amount' : 'Monto total'}</span>
                      <span className="flex items-center gap-1.5 font-['Inter'] font-semibold tracking-normal text-gray-200">
                        <img src={URL_DIAMANTE} className="h-3.5 w-3.5 object-contain" alt="Diamond" />
                        <span id="resumen-cant-total">{totalDiamantes.toLocaleString('en-US')}</span>
                      </span>
                    </div>

                    <div className="mb-4 flex flex-col gap-2.5 rounded-lg border border-[#2d2d3a] bg-[#22222c] px-4 py-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[#b8b8c4]">{isEN ? 'Base Price' : 'Precio inicial'}</span>
                        <span className="flex items-center gap-1.5 font-['Inter'] font-semibold tracking-normal text-gray-200">
                          <img src={URL_DIAMANTE} className="h-3.5 w-3.5 object-contain" alt="Diamond" />
                          <span id="resumen-cant-inicial">{selectedPkg.cant.toLocaleString('en-US')}</span>
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#b8b8c4]">{isEN ? '+ General Bonus' : '+ Bonus General'}</span>
                        <span className="flex items-center gap-1.5 font-['Inter'] font-semibold tracking-normal text-gray-200">
                          <img src={URL_DIAMANTE} className="h-3.5 w-3.5 object-contain" alt="Diamond" />
                          <span id="resumen-bonus-resumen">{bonus.toLocaleString('en-US')}</span>
                        </span>
                      </div>
                    </div>
                  </>
                )}

                <div className="flex flex-col gap-3.5 text-[15px]">
                  <div className="flex items-center justify-between">
                    <span className="text-[#c8c8d4]">{isEN ? 'Price' : 'Precio'}</span>
                    <span className="font-['Inter'] font-semibold tracking-normal text-gray-200" id="resumen-precio">
                      US$ {selectedPkg.precio.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#c8c8d4]">{isEN ? 'Payment Method' : 'Método de pago'}</span>
                    <span className="text-white" id="resumen-metodo">
                      PayPal
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="shrink-0 text-[#c8c8d4]">{isEN ? 'Player Name' : 'Nombre del jugador'}</span>
                    <span className="truncate font-medium text-white" id="resumen-id">
                      {verifiedNickname || (isEN ? 'Player' : 'Jugador')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t-[10px] border-[#121218] px-6 py-6 sm:px-8">
                <div className="mb-3 text-[15px] font-semibold text-white">{isEN ? 'Promo Code' : 'Código promocional'}</div>
                <div className="flex items-stretch">
                  <input
                    placeholder={
                      isEN
                        ? 'Enter promo code here, e.g. PROMO1234'
                        : 'Ingresa el código promocional aquí, ej: PROMO1234'
                    }
                    value={promoCode}
                    disabled={screen === 'loading-exito'}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="min-w-0 flex-1 rounded-l-md border border-r-0 border-[#343442] bg-[#252530] px-3.5 py-2.5 text-sm text-white placeholder-[#7a7a88] outline-none disabled:opacity-60"
                  />
                  <button
                    type="button"
                    disabled={screen === 'loading-exito'}
                    className={`shrink-0 cursor-pointer rounded-r-md px-4 py-2.5 text-xs font-bold tracking-wide transition-colors disabled:opacity-60 ${
                      promoCode.trim()
                        ? 'bg-[#e53e3e] text-white hover:bg-[#c53030]'
                        : 'bg-[#6e2d31] text-[#c88c90] hover:bg-[#893638] hover:text-white'
                    }`}
                  >
                    {isEN ? 'APPLY' : 'APLICAR'}
                  </button>
                </div>
              </div>

              <div className="border-t-[10px] border-[#121218] px-6 py-6 sm:px-8">
                {paymentCancelled && screen === 'resumen' && (
                  <p
                    id="mensaje-transaccion-cancelada"
                    className="mb-3 text-sm font-medium text-[#ef4444]"
                  >
                    {isEN ? 'The new transaction was canceled' : 'La nueva transacción fue cancelada'}
                  </p>
                )}
                <button
                  id="btn-continuar-pago"
                  type="button"
                  disabled={screen === 'loading-exito'}
                  onClick={handleContinuePayment}
                  className={`flex min-h-[58px] w-full cursor-pointer items-center justify-center rounded-md border-none bg-[#ffc439] py-3.5 text-center text-xl font-black italic shadow-sm transition-colors hover:bg-[#f7b928] disabled:cursor-wait ${
                    paymentCancelled && screen === 'resumen'
                      ? 'ring-2 ring-[#009cde] outline outline-2 outline-offset-2 outline-[#003087]'
                      : ''
                  }`}
                >
                  {screen === 'loading-exito' ? (
                    <div className="spinner-paypal-yellow" aria-label="Loading" />
                  ) : (
                    <>
                      <span className="text-[#003087]">Pay</span>
                      <span className="text-[#009cde]">Pal</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-auto w-full px-4 pb-6 pt-8">
              <div className="mx-auto flex w-full max-w-[980px] flex-col items-center justify-between gap-2 border-t border-[#262630] pt-5 text-xs text-[#7c7c88] md:flex-row">
                <div>{isEN ? '© Garena Online. All rights reserved.' : '© Garena Online. Todos los derechos reservados.'}</div>
                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
                  <a href="#preguntas" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    {isEN ? 'FAQ' : 'Preguntas'}
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a href="#ayuda" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    Help Center
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a
                    href="#terminos"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowTermsPage(true);
                    }}
                    className="text-[#7c7c88] no-underline hover:text-white"
                  >
                    {isEN ? 'Terms and Conditions' : 'Términos y Condiciones'}
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a href="#privacidad" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    {isEN ? 'Privacy Policy' : 'Política de privacidad'}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {screen === 'loading-paypal' && (
        <div className="screen bg-white" id="pantalla-cargando-paypal">
          <div className="relative flex h-[96px] w-[96px] items-center justify-center">
            <div className="absolute inset-0 h-full w-full animate-spin rounded-full border-4 border-[#f3f3f3] border-t-[#0070ba]" />
            <svg
              className="relative z-[1] block"
              width="38"
              height="38"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#6b7280"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-label="Seguro"
            >
              <rect x="5" y="11" width="14" height="10" rx="2" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          </div>
        </div>
      )}

      {screen === 'metodos' && selectedPkg && (
        <div
          className="screen screen-metodos"
          id="pantalla-metodos"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isCompletingPay) {
              handleCancelPayment();
            }
          }}
        >
          <button
            type="button"
            aria-label="Cerrar PayPal"
            disabled={isCompletingPay}
            onClick={handleCancelPayment}
            className="fixed right-6 top-6 z-[10003] hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full text-2xl font-light text-white/90 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40 md:flex"
          >
            ✕
          </button>
          <div className="modal-paypal-nuevo">
            <div className="flex select-none items-center justify-between bg-[#2b2b2b] px-3 py-2 text-[12px] text-[#e5e5e5]">
              <div className="flex items-center gap-2">
                <img
                  src="https://img.icons8.com/color/48/paypal.png"
                  alt=""
                  className="h-3.5 w-3.5 object-contain"
                />
                <span>Pago con Paypal - Google Chrome</span>
              </div>
              <div className="flex items-center gap-4 text-[13px] text-[#cfcfcf]">
                <span className="leading-none">─</span>
                <span className="leading-none">□</span>
                <button
                  type="button"
                  aria-label="Cerrar"
                  disabled={isCompletingPay}
                  onClick={handleCancelPayment}
                  className="cursor-pointer border-none bg-transparent px-1 text-[13px] leading-none text-[#cfcfcf] hover:text-white disabled:opacity-40"
                >
                  ✕
                </button>
              </div>
            </div>
            {isPayPalLoading ? (
              <div
                className="flex flex-1 items-center justify-center bg-white py-24"
                aria-label="Cargando PayPal"
              >
                <div className="relative flex h-[96px] w-[96px] items-center justify-center">
                  <div className="absolute inset-0 h-full w-full animate-spin rounded-full border-4 border-[#f3f3f3] border-t-[#0070ba]" />
                  <svg
                    className="relative z-[1] block"
                    width="38"
                    height="38"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#6b7280"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                </div>
              </div>
            ) : (
              <>
                <div className="pp-top-bar">
                  <div className="pp-circulo-d overflow-hidden">
                    {paypalAvatar ? (
                      <img src={paypalAvatar} alt="Perfil PayPal" className="h-full w-full object-cover" />
                    ) : (
                      'D'
                    )}
                  </div>
                  <div className="pp-texto-titulo">PayPal</div>
                </div>

                <div className="soft-box">
                  <div className="mb-[15px] text-sm font-semibold text-[#111]">Pagar con</div>
                  <div className="flex items-start justify-between">
                    <div className="flex gap-2.5">
                      <input
                        type="radio"
                        checked
                        readOnly
                        className="mt-[5px] h-[18px] w-[18px] cursor-pointer accent-[#0070ba]"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <img src="https://img.icons8.com/color/48/paypal.png" alt="PayPal" className="w-[30px]" />
                          <span className="text-base font-medium text-[#111]">Saldo de PayPal</span>
                        </div>
                        <div
                          id="saldo-disponible-texto"
                          className={`ml-[38px] mt-1 font-['Inter'] text-[13px] text-[#555] ${
                            strikethroughBalance ? 'line-through decoration-black decoration-2' : ''
                          }`}
                        >
                          {formatSaldo(saldoPaypal)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-['Inter'] text-base font-semibold text-[#111]" id="pp-monto-box">
                        {fmtMonto(selectedPkg.precio)}
                      </div>
                      <div className="text-xs text-[#555]">USD</div>
                    </div>
                  </div>
                  <div className="mt-[15px] border-t border-[#eee] pt-[15px]">
                    <a
                      href="#agregar-tarjeta"
                      onClick={(e) => e.preventDefault()}
                      className="text-[15px] font-medium text-[#0070ba] no-underline"
                    >
                      + Agregar tarjeta
                    </a>
                  </div>
                </div>

                <div className="soft-box mt-0 flex items-start justify-between">
                  <img width={32} height={32} src="https://img.icons8.com/windows/32/shopping-bag.png" alt="Carrito" />
                  <div className="text-right">
                    <div className="font-['Inter'] text-base font-bold text-[#111]" id="pp-monto-bag">
                      {fmtMonto(selectedPkg.precio)}
                    </div>
                    <div className="mt-1 font-['Inter'] text-xs text-[#555]">Tipo de cambio de PayPal: 1 USD =</div>
                    <div className="font-['Inter'] text-xs text-[#555]">1US$</div>
                  </div>
                </div>

                <div className="mt-auto border-t border-[#e8e8e8] bg-[#f4f4f6] p-5 md:bg-[#f2f2f5] md:px-4 md:py-3.5">
                  <button
                    className="pp-btn-completar"
                    id="btn-completar"
                    type="button"
                    disabled={isCompletingPay}
                    onClick={handleCompletePayment}
                  >
                    {isCompletingPay ? (
                      <div className="spinner-btn" />
                    ) : (
                      <span>Pagar</span>
                    )}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {screen === 'exito' && selectedPkg && (
        <div className="screen screen-exito" id="pantalla-exito">
          <div className="recibo-oficial bg-[#1b1b25]">
            <div className="relative flex min-h-[280px] w-full flex-col items-center justify-center overflow-hidden bg-[#1e1e26] px-6 pb-10 pt-11 text-center md:min-h-[330px]">
              <img
                src="https://assets.garena.com/gop/mshop/www/live/assets/free-fire-0273c16e.jpg"
                alt=""
                aria-hidden="true"
                width={761}
                height={314}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center md:inset-x-auto md:left-1/2 md:w-[761px] md:max-w-full md:-translate-x-1/2 md:object-contain"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(30,30,38,0.18)_0%,rgba(30,30,38,0.75)_72%,rgba(30,30,38,1)_100%)]"
              />
              <div className="relative z-[2] flex flex-col items-center">
              <svg
                width="1em"
                height="1em"
                viewBox="0 0 90 90"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="mb-5 text-[92px]"
              >
                <path
                  d="M45 0C56.9774 0 67.8619 4.6794 75.925 12.3098L70.539 16.8614C63.792 10.734 54.832 7 45 7C24.0132 7 7 24.0132 7 45C7 65.9868 24.0132 83 45 83C65.9868 83 83 65.9868 83 45C83 38.173 81.1997 31.7666 78.0479 26.2294L82.8327 20.6244C87.3679 27.6487 90 36.017 90 45C90 69.8528 69.8528 90 45 90C20.1472 90 0 69.8528 0 45C0 20.1472 20.1472 0 45 0Z"
                  fill="url(#paint0_linear_1200_20221)"
                />
                <path
                  d="M26.674 42.1661L40.2705 59.7618C41.1683 60.9236 42.9017 60.9816 43.8751 59.8822L83.2346 15.4295C83.9457 14.6263 83.9094 13.4085 83.1517 12.6491C82.3925 11.8883 81.1721 11.8508 80.3677 12.5635L41.5 46.9997L31.1913 37.9281C29.9592 36.8437 28.0966 36.9031 26.9359 38.0637C25.8291 39.1706 25.7169 40.9275 26.674 42.1661Z"
                  fill="url(#paint1_linear_1200_20221)"
                />
                <defs>
                  <linearGradient
                    id="paint0_linear_1200_20221"
                    x1="44.8584"
                    y1="0"
                    x2="44.8584"
                    y2="90"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#34D17D" />
                    <stop offset="1" stopColor="#21C46D" />
                  </linearGradient>
                  <linearGradient
                    id="paint1_linear_1200_20221"
                    x1="44.8584"
                    y1="0"
                    x2="44.8584"
                    y2="90"
                    gradientUnits="userSpaceOnUse"
                  >
                    <stop stopColor="#34D17D" />
                    <stop offset="1" stopColor="#21C46D" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="mb-2 text-xl/none font-bold text-text-title">{isEN ? 'Payment completed!' : '¡Pago finalizado!'}</div>
              <div className="flex flex-col gap-2 text-base text-gray-200">
                <div className="flex flex-col items-center">
                  {isEN ? 'Transaction ID' : 'ID del movimiento'}
                  <div className="mt-1 flex items-center">
                    <span id="id-movimiento-texto" className="select-all font-['Inter'] text-lg font-semibold tracking-normal text-gray-200 drop-shadow-md">
                      {txId}
                    </span>
                    <button
                      id="btn-copiar-id"
                      type="button"
                      onClick={handleCopyId}
                      className="ms-2 cursor-pointer align-middle transition-colors hover:text-emerald-400"
                      aria-label="Copiar"
                      title="Copiar ID"
                    >
                      {copiedId ? (
                        <svg
                          id="icon-check"
                          className="text-emerald-400"
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      ) : (
                        <svg
                          id="icon-copy"
                          width="1.2em"
                          height="1.2em"
                          viewBox="0 0 80 80"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          className="text-white hover:text-emerald-400"
                        >
                          <path
                            d="M33 4C26.9249 4 22 8.92487 22 15V15.64H28V15C28 12.2386 30.2386 10 33 10H65C67.7614 10 70 12.2386 70 15V47C70 49.7614 67.7614 52 65 52H64.36V58H65C71.0751 58 76 53.0751 76 47V15C76 8.92487 71.0751 4 65 4H33Z"
                            fill="currentColor"
                          />
                          <path
                            fillRule="evenodd"
                            clipRule="evenodd"
                            d="M15 22C8.92487 22 4 26.9249 4 33V65C4 71.0751 8.92487 76 15 76H47C53.0751 76 58 71.0751 58 65V33C58 26.9249 53.0751 22 47 22H15ZM10 33C10 30.2386 12.2386 28 15 28H47C49.7614 28 52 30.2386 52 33V65C52 67.7614 49.7614 70 47 70H15C12.2386 70 10 67.7614 10 65V33Z"
                            fill="currentColor"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                  <p
                    id="copy-feedback"
                    className={`mt-1 h-4 text-[11px] text-emerald-400 transition-opacity ${
                      copiedId ? 'opacity-100' : 'opacity-0'
                    }`}
                  >
                    {isEN ? 'ID copied' : 'ID copiado'}
                  </p>
                </div>
              </div>
              </div>
            </div>

            <div className="mx-auto flex w-full max-w-[660px] flex-col bg-[#1b1b25] px-7 pb-12 pt-7">
              {isSpecialOffer ? (
                <div className="flex w-full items-center justify-between gap-4 text-[17px] text-[#d7d7df]">
                  <span className="shrink-0">{isEN ? 'Total amount' : 'Monto total'}</span>
                  <span id="exito-cant" className="text-right text-[17px] font-semibold text-white">
                    {getPkgName(selectedPkg)}
                  </span>
                </div>
              ) : (
                <>
                  <div className="flex w-full items-center justify-between text-[17px] text-[#d7d7df]">
                    <span>{isEN ? 'Total amount' : 'Monto total'}</span>
                    <span className="flex items-center gap-1.5 font-['Inter'] text-[17px] font-semibold tracking-normal text-gray-200">
                      <img src={URL_DIAMANTE} alt="Diamond" className="h-4 w-4 object-contain" />
                      <span id="exito-cant">{totalDiamantes.toLocaleString('en-US')}</span>
                    </span>
                  </div>
                  <div className="mt-4 flex w-full flex-col gap-3.5 rounded-lg border border-[#2d2d3a] bg-[#24242f] px-5 py-4 text-[15px]">
                    <div className="flex items-center justify-between text-[#c8c8d4]">
                      <span>{isEN ? 'Base Price' : 'Precio inicial'}</span>
                      <span className="flex items-center gap-1.5 font-['Inter'] font-semibold tracking-normal text-gray-200">
                        <img src={URL_DIAMANTE} alt="Diamond" className="h-4 w-4 object-contain" />
                        <span id="exito-cant-inicial">{selectedPkg.cant.toLocaleString('en-US')}</span>
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#c8c8d4]">
                      <span>{isEN ? '+ General Bonus' : '+ Bonus General'}</span>
                      <span className="flex items-center gap-1.5 font-['Inter'] font-semibold tracking-normal text-gray-200">
                        <img src={URL_DIAMANTE} alt="Diamond" className="h-4 w-4 object-contain" />
                        <span id="exito-bonus">{bonus.toLocaleString('en-US')}</span>
                      </span>
                    </div>
                  </div>
                </>
              )}
              <div className="mt-7 flex w-full flex-col gap-5 text-[16px] text-[#c8c8d4]">
                <div className="flex items-center justify-between">
                  <span>{isEN ? 'Price' : 'Precio'}</span>
                  <span id="exito-precio" className="font-['Inter'] font-semibold tracking-normal text-gray-200">
                    US$ {selectedPkg.precio.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{isEN ? 'Game' : 'Juego'}</span>
                  <span className="text-white">Free Fire</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{isEN ? 'Payment Method' : 'Método de pago'}</span>
                  <span id="exito-metodo" className="text-white">
                    PayPal
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>{isEN ? 'Transaction Time' : 'Tiempo de movimiento'}</span>
                  <span id="exito-tiempo" className="font-['Inter'] font-semibold tracking-normal text-gray-200">
                    {txTime}
                  </span>
                </div>
              </div>
              <button
                id="btn-volver-inicio"
                type="button"
                onClick={handleReturnHome}
                className="mt-10 w-full cursor-pointer rounded-md bg-[#ea3e33] py-4 text-[15px] font-bold text-white transition-colors hover:bg-[#d6342a] active:scale-[0.99]"
              >
                {isEN ? 'Back to Home' : 'Volver a Página de Inicio'}
              </button>
            </div>
            <div className="mt-auto w-full px-4 pb-6 pt-8">
              <div className="mx-auto flex w-full max-w-[980px] flex-col items-center justify-between gap-2 border-t border-[#262630] pt-5 text-xs text-[#7c7c88] md:flex-row">
                <div>{isEN ? '© Garena Online. All rights reserved.' : '© Garena Online. Todos los derechos reservados.'}</div>
                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
                  <a href="#preguntas" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    {isEN ? 'FAQ' : 'Preguntas'}
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a href="#ayuda" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    Help Center
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a
                    href="#terminos"
                    onClick={(e) => {
                      e.preventDefault();
                      setShowTermsPage(true);
                    }}
                    className="text-[#7c7c88] no-underline hover:text-white"
                  >
                    {isEN ? 'Terms and Conditions' : 'Términos y Condiciones'}
                  </a>
                  <span className="text-[#3f3f4c]">|</span>
                  <a href="#privacidad" onClick={(e) => e.preventDefault()} className="text-[#7c7c88] no-underline hover:text-white">
                    {isEN ? 'Privacy Policy' : 'Política de privacidad'}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showLoginModal && (
        <div
          id="modalIniciarSesion"
          className="fixed inset-0 z-[100001] flex items-center justify-center bg-black/75 p-4"
          onClick={() => {
            setShowLoginModal(false);
            setModalHistoryOpen(false);
          }}
        >
          <div
            className="relative w-full max-w-[390px] overflow-hidden rounded-xl bg-[#252531] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative h-[116px] w-full overflow-hidden">
              <img
                src="https://assets.garena.com/gop/mshop/www/live/assets/FF-f997537d.jpg"
                alt="Free Fire"
                className="h-full w-full object-cover object-top"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-[#252531]" />
              <button
                type="button"
                aria-label="Cerrar"
                onClick={() => {
                  setShowLoginModal(false);
                  setModalHistoryOpen(false);
                }}
                className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-md bg-black/45 text-white transition-colors hover:bg-black/65"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <div className="relative z-10 -mt-12 flex items-start gap-4 px-6">
              <img
                src={ICONO_FF}
                alt="Free Fire"
                className="h-[74px] w-[74px] shrink-0 rounded-xl border-2 border-[#252531] object-cover shadow-lg"
              />
              <div className="pt-8">
                <h2 className="text-[18px] font-bold leading-tight text-white">Free Fire</h2>
                <p className="mt-1 text-[13px] leading-snug text-[#a8a8b3]">
                  {isEN ? 'Log in for extra promotions' : 'Inicia sesión para promociones adicionales'}
                </p>
              </div>
            </div>

            <div className="px-6 pb-6 pt-5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleVerifyId();
                }}
              >
                <label
                  className="mb-2 flex items-center gap-1 text-[15px]/4 font-medium text-text-title"
                  htmlFor="player-id-modal"
                >
                  {isEN ? 'Player ID' : 'ID de jugador'}
                  <button
                    type="button"
                    onClick={() => setShowIdHelpModal(true)}
                    className="inline-flex cursor-pointer border-none bg-transparent p-0 text-sm text-text-title/80 transition-opacity hover:opacity-75"
                    aria-label={isEN ? 'Player ID help' : 'Ayuda ID de jugador'}
                  >
                    <QuestionIcon />
                  </button>
                </label>

                <div ref={modalHistoryRef} className="relative">
                  <input
                    id="player-id-modal"
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder={isEN ? 'Please enter player ID here.' : 'Introduce el ID del jugador aquí.'}
                    value={playerId}
                    onChange={handlePlayerIdChange}
                    onPaste={handlePlayerIdPaste}
                    className={`h-[46px] w-full rounded-md border bg-[#353542] px-4 pr-11 font-['Inter'] text-[16px] font-medium tracking-[0.015em] text-[#d7d7d9] placeholder:font-['Plus_Jakarta_Sans'] placeholder:font-normal placeholder:text-[#9c9ca6] outline-none ${
                      estadoMsg?.type === 'invalido' ? 'border-[#e4372e]' : 'border-[#3f3f4e]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label="Historial de ID"
                    onClick={() => setModalHistoryOpen((o) => !o)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 cursor-pointer text-lg text-text-secondary transition-opacity hover:opacity-70"
                  >
                    <svg
                      width="1em"
                      height="1em"
                      viewBox="0 0 80 80"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      className={`transition-transform duration-150 ${modalHistoryOpen ? 'rotate-180' : ''}`}
                    >
                      <path
                        fillRule="evenodd"
                        clipRule="evenodd"
                        d="M17.1716 28.1716C18.7337 26.6095 21.2663 26.6095 22.8284 28.1716L40 45.3431L57.1716 28.1716C58.7337 26.6095 61.2663 26.6095 62.8284 28.1716C64.3905 29.7337 64.3905 32.2663 62.8284 33.8284L42.8284 53.8284C41.2663 55.3905 38.7337 55.3905 37.1716 53.8284L17.1716 33.8284C15.6095 32.2663 15.6095 29.7337 17.1716 28.1716Z"
                        fill="currentColor"
                      />
                    </svg>
                  </button>

                  <PlayerHistoryDropdown
                    open={modalHistoryOpen}
                    isEN={isEN}
                    iconSrc={ICONO_FF}
                    items={recentPlayers}
                    onSelect={handleSelectHistoryPlayer}
                    onDelete={handleDeleteHistoryItem}
                    onClose={() => setModalHistoryOpen(false)}
                  />
                </div>

                {estadoMsg && (
                  <p className="mt-2 text-[13px] font-medium text-[#e4372e]">
                    {estadoMsg.text}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={isVerifying}
                  className={`mt-4 h-[46px] w-full rounded-md border-none text-[15px] font-bold transition-colors ${
                    isVerifying
                      ? 'cursor-wait bg-[#414149] text-[#9c9ca6]'
                      : 'cursor-pointer bg-[#e4372e] text-white hover:bg-[#cf2f27]'
                  }`}
                >
                  {isEN ? 'Login' : 'Iniciar Sesión'}
                </button>
              </form>

              <div className="mt-5 flex flex-col items-center gap-3.5 text-xs text-text-secondary md:text-sm/[22px]">
                <div className="flex w-full items-center gap-3 text-center">
                  <span className="h-px flex-1 bg-[#3d3d46]" />
                  <span className="shrink-0 font-normal">{isEN ? 'Or login with an account' : 'O ingresa con una cuenta'}</span>
                  <span className="h-px flex-1 bg-[#3d3d46]" />
                </div>
                <SocialLoginIcons />
              </div>
            </div>
          </div>
        </div>
      )}

      {showLogoutModal && (
        <div
          className="fixed inset-0 z-[100001] flex items-center justify-center overflow-y-auto bg-black/50 p-5"
          id="modalConfirmarSalir"
        >
          <div className="grid h-full w-full place-items-center p-2">
            <div className="relative flex w-80 flex-col gap-5 rounded-lg bg-[#252531] p-6 text-center shadow-lg">
              <div className="flex flex-col gap-3">
                <h2 className="text-base/none font-bold text-[#d3d3d6]">{isEN ? 'Not your account?' : '¿No es tu cuenta?'}</h2>
                <p className="text-sm/[22px] text-[#b7b5bb]">
                  {isEN
                    ? 'Please log out and sign in with a new account'
                    : 'Por favor cierra sesión e inicia sesión con una nueva cuenta'}
                </p>
              </div>
              <div className="flex gap-4">
                <button
                  id="btn-cancelar-salir"
                  type="button"
                  onClick={() => setShowLogoutModal(false)}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border border-[#e4372e] bg-[#1b1b25] px-5 py-1 text-center text-sm font-bold leading-none text-[#e4372e] transition-colors hover:bg-[#2a1f24]"
                >
                  {isEN ? 'Cancel' : 'Cancelar'}
                </button>
                <button
                  id="btn-confirmar-salir"
                  type="button"
                  onClick={handleConfirmLogout}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-md border-none bg-[#e4372e] px-5 py-1 text-center text-sm font-bold leading-none text-white transition-colors hover:bg-[#cf2f27]"
                >
                  {isEN ? 'Log out' : 'Salir'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <RegionModal
        open={showRegionModal}
        anchorRef={regionButtonRef}
        currentRegion={selectedRegion}
        currentLang={selectedLang}
        onClose={() => setShowRegionModal(false)}
        onSave={(region, lang) => {
          setSelectedRegion(region);
          setSelectedLang(lang);
          setShowRegionModal(false);
        }}
      />

      {showOwnerPanel && (
        <div
          id="panel-dueno-modcrizsx"
          className="fixed inset-0 z-[200000] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowOwnerPanel(false);
          }}
        >
          <div className="w-full max-w-[420px] overflow-hidden rounded-xl border border-[#323244] bg-[#1a1a24] text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#2b2b3a] bg-[#14141c] px-5 py-4">
              <h2 className="text-base font-bold tracking-wide text-white">DUEÑO MODCRIZSX</h2>
              <button
                type="button"
                onClick={() => setShowOwnerPanel(false)}
                className="cursor-pointer rounded-md p-1 text-[#9a9aa8] transition-colors hover:bg-white/10 hover:text-white"
                aria-label="Cerrar panel"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M18 6L6 18M6 6l12 12" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            <div className="flex flex-col gap-5 p-5">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#b0b0c0]">
                  Foto de perfil de PayPal
                </label>
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#0070ba] text-xl font-bold text-white ring-2 ring-[#343448]">
                    {ownerAvatarDraft.trim() ? (
                      <img src={ownerAvatarDraft.trim()} alt="Vista previa" className="h-full w-full object-cover" />
                    ) : (
                      'D'
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-2">
                    <label className="inline-flex cursor-pointer items-center justify-center rounded-md bg-[#282836] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#343446]">
                      Subir imagen desde dispositivo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setOwnerAvatarDraft(reader.result);
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={ownerAvatarDraft.startsWith('data:') ? '' : ownerAvatarDraft}
                        onChange={(e) => setOwnerAvatarDraft(e.target.value)}
                        placeholder="O pega la URL de la foto..."
                        className="min-w-0 flex-1 rounded-md border border-[#343446] bg-[#121218] px-3 py-1.5 text-xs text-white placeholder-[#707080] outline-none focus:border-[#0070ba]"
                      />
                      {ownerAvatarDraft && (
                        <button
                          type="button"
                          onClick={() => setOwnerAvatarDraft('')}
                          className="shrink-0 cursor-pointer rounded-md border border-[#3c3c4e] bg-[#242432] px-2.5 py-1.5 text-xs text-[#d0d0dc] hover:bg-[#323244]"
                        >
                          Quitar
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="owner-saldo-input" className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[#b0b0c0]">
                  Cantidad disponible (USD)
                </label>
                <input
                  id="owner-saldo-input"
                  type="number"
                  step="0.01"
                  min="0"
                  value={ownerSaldoDraft}
                  onChange={(e) => setOwnerSaldoDraft(e.target.value)}
                  className="w-full rounded-md border border-[#343446] bg-[#121218] px-3.5 py-2.5 text-sm font-medium text-white outline-none focus:border-[#0070ba]"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#2f2f3f] bg-[#22222e] px-4 py-3">
                <span className="text-sm font-medium text-white">
                  Tachar cantidad con línea negra
                </span>
                <input
                  type="checkbox"
                  checked={ownerStrikeDraft}
                  onChange={(e) => setOwnerStrikeDraft(e.target.checked)}
                  className="h-4 w-4 cursor-pointer accent-[#e53e3e]"
                />
              </label>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowOwnerPanel(false)}
                  className="flex-1 cursor-pointer rounded-md border border-[#363648] bg-[#252532] py-2.5 text-sm font-semibold text-[#d0d0dc] transition-colors hover:bg-[#303040]"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const parsedNum = Number(ownerSaldoDraft);
                    const nextSaldo = Number.isFinite(parsedNum) && parsedNum >= 0 ? parsedNum : saldoPaypal;
                    const nextAvatar = ownerAvatarDraft.trim() || null;
                    setSaldoPaypal(nextSaldo);
                    setPaypalAvatar(nextAvatar);
                    setStrikethroughBalance(ownerStrikeDraft);
                    try {
                      localStorage.setItem(
                        OWNER_CONFIG_KEY,
                        JSON.stringify({ avatar: nextAvatar, saldo: nextSaldo, strike: ownerStrikeDraft })
                      );
                    } catch {
                      // Storage unavailable
                    }
                    setShowOwnerPanel(false);
                  }}
                  className="flex-1 cursor-pointer rounded-md border-none bg-[#e53e3e] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#c53030]"
                >
                  Guardar cambios
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <AccountAccessModal
        open={showAccountModal}
        onClose={() => setShowAccountModal(false)}
        authReady={authReady}
        user={fbUser}
        profile={userProfile}
        isAdmin={isUserAdmin}
        localDeviceLabel={localDevice.label}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        authError={authError}
      />

      {offerInfoModal && (
        <div
          id="modal-info-oferta"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100004] flex items-center justify-center bg-black/65 p-4"
          onClick={() => setOfferInfoModal(null)}
        >
          <div
            className="flex w-full max-w-[332px] flex-col items-center rounded-xl bg-[#252531] px-5 pb-5 pt-4 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {offerInfoModal.img && (
              <div className="mb-3 flex h-[168px] w-full items-center justify-center overflow-hidden">
                <img
                  src={offerInfoModal.img}
                  alt={getPkgName(offerInfoModal)}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
            <h3 className="m-0 text-[18px] font-bold leading-snug text-white">
              {getPkgName(offerInfoModal)}
            </h3>
            {getPkgDesc(offerInfoModal) && (
              <p className="mt-2.5 text-[13.5px] font-medium leading-[1.48] text-[#dcdce6]">
                {getPkgDesc(offerInfoModal)}
              </p>
            )}
            <button
              type="button"
              onClick={() => setOfferInfoModal(null)}
              className="mt-5 h-[42px] w-full cursor-pointer rounded-md border-none bg-[#e4372e] text-[14px] font-bold text-white transition-colors hover:bg-[#cf2f27]"
            >
              OK
            </button>
          </div>
        </div>
      )}

      {showIdHelpModal && (
        <div
          id="modal-ayuda-id"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[100004] flex items-center justify-center bg-black/75 p-4"
          onClick={() => setShowIdHelpModal(false)}
        >
          <div
            className="relative w-full max-w-[460px] overflow-hidden rounded-xl border border-[#3f3f4e] bg-[#1e1e26] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setShowIdHelpModal(false)}
              aria-label={isEN ? 'Close' : 'Cerrar'}
              className="absolute right-2.5 top-2.5 z-10 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-none bg-black/70 text-white transition-colors hover:bg-black/90"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" className="h-4 w-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <img
              src="/assets/aistudio/_CD7B2879-13DD-4BBD-B049-8DFEE38D71D4__9ede02a9.png"
              alt={isEN ? 'How to find your Free Fire Player ID' : 'Cómo encontrar tu ID de jugador en Free Fire'}
              className="block h-auto w-full object-contain"
            />
          </div>
        </div>
      )}

      {showTermsPage && <TermsOfServicePage onClose={() => setShowTermsPage(false)} />}

      <DevToolsGuard />
    </>
  );
}
