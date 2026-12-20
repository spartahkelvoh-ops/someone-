import { CircleId, LanguageCode, LevelName } from './types';

export const SUPPORTED_LANGUAGES: { code: LanguageCode; label: string; native: string }[] = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'sw', label: 'Swahili', native: 'Kiswahili' },
  { code: 'pt', label: 'Portuguese', native: 'Português' },
  { code: 'hi', label: 'Hindi', native: 'हिन्दी' },
  { code: 'es', label: 'Spanish', native: 'Español' },
  { code: 'fr', label: 'French', native: 'Français' },
];

export const HUG_PHRASES: Record<LanguageCode, string> = {
  en: 'You Are Not Alone',
  sw: 'Huko Peke Yako',
  pt: 'Voce Nao Esta Sozinho',
  hi: 'Tum Akele Nahi Ho',
  es: 'No Estas Solo',
  fr: 'Tu Nes Pas Seul',
};

export const FROM_PREFIX: Record<LanguageCode, string> = {
  en: 'From',
  sw: 'Kutoka kwa',
  pt: 'De',
  hi: 'Ki taraf se',
  es: 'De',
  fr: 'De la part de',
};

interface TranslationBundle {
  tagline: string;
  notDatingRule: string;
  privateChat: string;
  privateChatSub: string;
  groupChat: string;
  groupChatSub: string;
  lockedGroupText: string;
  navHome: string;
  navProfile: string;
  navNeedYou: string;
  navGuardian: string;
  navSupport: string;
  navSettings: string;
  signInTitle: string;
  signInSubtitle: string;
  continueGmail: string;
  continuePhone: string;
  phonePlaceholder: string;
  sendCode: string;
  enterOtp: string;
  verifyCode: string;
  freeForeverBadge: string;
  starsLabel: string;
  hugsLabel: string;
  levelProgress: string;
  maxLevelReached: string;
  profilePhotoTitle: string;
  takePhoto: string;
  chooseGallery: string;
  chooseAvatar: string;
  removePhoto: string;
  saveProfile: string;
  rewardAccountTitle: string;
  rewardAccountDesc: string;
  rewardTypeData: string;
  rewardTypeMoney: string;
  saveRewardAccount: string;
  findingSomeone: string;
  waitingSubtext: string;
  cancelSearch: string;
  report: string;
  next: string;
  block: string;
  endChat: string;
  sendMessagePlaceholder: string;
  send: string;
  holdOrTapVoice: string;
  stopVoice: string;
  tapToLoadVoice: string;
  tapToLoadPhoto: string;
  startVideo144p: string;
  switchToHdWifi: string;
  stopVideo: string;
  rateTitle: string;
  rateSubtitle: string;
  submitRating: string;
  skipRating: string;
  doubleTapHint: string;
  helpedMeBadge: string;
  silentSosSent: string;
  circlesTitle: string;
  circlesSubtitle: string;
  onlineCount: string;
  supportedBy: string;
  askPrivateTalk: string;
  requestSentToday: string;
  alreadyRequestedToday: string;
  incomingRequestTitle: string;
  yes: string;
  no: string;
  muteUser: string;
  banUser: string;
  supportSomeoneTitle: string;
  supportSomeoneLead: string;
  contactPartnerTeam: string;
  partnerThankYouHeading: string;
  settingsTitle: string;
  languageLabel: string;
  dataSaverLabel: string;
  dataSaverDesc: string;
  signOut: string;
  circleNames: Record<CircleId, string>;
  circleDescs: Record<CircleId, string>;
}

const en: TranslationBundle = {
  tagline: 'Find someone kind to talk to. Never dating. Always free.',
  notDatingRule: 'Kindness only · No dating, no flirting, never share OTP or PIN',
  privateChat: 'Private Chat',
  privateChatSub: '1-to-1 voice, text & 144p video with one kind person online',
  groupChat: 'Group Chat',
  groupChatSub: 'Join supportive Circles for late nights, students, mothers & prayer',
  lockedGroupText: 'You have {stars} out of 1000 stars to unlock Group Chat',
  navHome: 'Home',
  navProfile: 'Profile',
  navNeedYou: 'Need You',
  navGuardian: 'Guardian',
  navSupport: 'Support',
  navSettings: 'Settings',
  signInTitle: 'You do not have to carry tonight alone.',
  signInSubtitle: 'SOMEONE connects you with one kind human being for real conversation. Lite, fast, and built for every phone.',
  continueGmail: 'Continue with Gmail',
  continuePhone: 'Continue with Phone',
  phonePlaceholder: '+254 712 345 678',
  sendCode: 'Send Code',
  enterOtp: 'Enter 6-digit code',
  verifyCode: 'Verify & Enter',
  freeForeverBadge: 'Free forever · No ads · Low Data ON',
  starsLabel: 'Total Stars',
  hugsLabel: 'Total Hugs',
  levelProgress: 'You have {current} out of {target} stars to {next}',
  maxLevelReached: 'Highest Guardian honor reached ({current} stars)',
  profilePhotoTitle: 'Profile Photo',
  takePhoto: 'Take Photo',
  chooseGallery: 'Choose from Gallery',
  chooseAvatar: 'Choose Avatar',
  removePhoto: 'Remove Photo',
  saveProfile: 'Save Profile',
  rewardAccountTitle: 'Super SOMEONE Reward Account',
  rewardAccountDesc: 'Receive Partner-sponsored mobile data bundles or helper rewards for supporting others.',
  rewardTypeData: 'Data Bundle',
  rewardTypeMoney: 'Helper Reward',
  saveRewardAccount: 'Save Reward Account',
  findingSomeone: 'Finding someone kind online...',
  waitingSubtext: 'Super SOMEONEs and Trusted helpers are matched first to keep wait times short.',
  cancelSearch: 'Cancel',
  report: 'Report',
  next: 'Next',
  block: 'Block',
  endChat: 'End Chat',
  sendMessagePlaceholder: 'Write something kind...',
  send: 'Send',
  holdOrTapVoice: 'Voice Note',
  stopVoice: 'Stop & Send',
  tapToLoadVoice: 'Tap to load voice note (Low Data)',
  tapToLoadPhoto: 'Tap to load photo',
  startVideo144p: 'Video (144p)',
  switchToHdWifi: 'Switch to HD (WiFi only)',
  stopVideo: 'End Video',
  rateTitle: 'Give 1 to 5 stars to {name}',
  rateSubtitle: 'Stars unlock Trusted matching, Group Circles, and Super SOMEONE rewards.',
  submitRating: 'Give Stars',
  skipRating: 'Skip',
  doubleTapHint: 'Double tap screen: Hug · Double tap message: +1 Star · Triple tap: Silent SOS',
  helpedMeBadge: 'This helped me',
  silentSosSent: 'Silent SOS sent to Admin & Guardians.',
  circlesTitle: 'Support Circles',
  circlesSubtitle: 'Safe, moderated rooms for shared understanding. Tap any name to view profile.',
  onlineCount: '{count} online',
  supportedBy: 'This Circle is supported by {partner}',
  askPrivateTalk: 'Ask to Talk Privately',
  requestSentToday: 'Private talk request sent.',
  alreadyRequestedToday: 'Already asked today (1 request per person/day)',
  incomingRequestTitle: '{name} asked to talk privately',
  yes: 'Yes',
  no: 'No',
  muteUser: 'Mute',
  banUser: 'Remove User',
  supportSomeoneTitle: 'Support SOMEONE',
  supportSomeoneLead: 'Users never pay. SOMEONE is free forever, with zero ads and zero data selling. Partners sponsor Circles, data bundles, and rewards for helpers.',
  contactPartnerTeam: 'Contact Partner Team',
  partnerThankYouHeading: 'Thank you to our Partners helping stop loneliness',
  settingsTitle: 'Settings & Low Data',
  languageLabel: 'App Language',
  dataSaverLabel: 'Low Data Mode (2G / 3G)',
  dataSaverDesc: 'ON by default. Blocks big images in chat, compresses photos under 200KB, sends small text first, and caches messages for 2G/3G.',
  signOut: 'Sign Out',
  circleNames: {
    'cant-sleep': 'Cant Sleep',
    'lonely-tonight': 'Lonely Tonight',
    mothers: 'Mothers',
    students: 'Students',
    'pray-with-me': 'Pray With Me',
    'just-want-to-chat': 'Just Want To Chat',
  },
  circleDescs: {
    'cant-sleep': 'Gentle company when the night feels too quiet.',
    'lonely-tonight': 'Open ears and warmth for anyone feeling alone right now.',
    mothers: 'Mums supporting mums through every season.',
    students: 'Exam stress, new cities, and late-night encouragement.',
    'pray-with-me': 'Quiet faith, hope, and peaceful prayer together.',
    'just-want-to-chat': 'Everyday friendly conversation about life and small joys.',
  },
};

const sw: TranslationBundle = {
  ...en,
  tagline: 'Pata mtu mwema wa kuzungumza naye. Si uchumba. Bure milele.',
  notDatingRule: 'Wema pekee · Hakuna uchumba, usishiriki OTP au PIN',
  privateChat: 'Mazungumzo ya Faragha',
  privateChatSub: 'Sauti, ujumbe na video ya 144p ya data ndogo na mtu mmoja',
  groupChat: 'Vikundi vya Mazungumzo',
  groupChatSub: 'Jiunge na Miduara ya msaada kwa usiku mpweke, wanafunzi, akina mama na maombi',
  lockedGroupText: 'Una nyota {stars} kati ya 1000 kufungua Vikundi vya Mazungumzo',
  navHome: 'Nyumbani',
  navProfile: 'Wasifu',
  navNeedYou: 'Wanaokuhitaji',
  navGuardian: 'Mlinzi',
  navSupport: 'Ushirika',
  navSettings: 'Mipangilio',
  continueGmail: 'Endelea na Gmail',
  continuePhone: 'Endelea na Simu',
  levelProgress: 'Una nyota {current} kati ya {target} kufika {next}',
  send: 'Tuma',
  report: 'Ripoti',
  next: 'Mwingine',
  block: 'Zuia',
  yes: 'Ndiyo',
  no: 'Hapana',
  supportedBy: 'Mduara huu unadhaminiwa na {partner}',
  askPrivateTalk: 'Omba Kuzungumza Faraghani',
  supportSomeoneTitle: 'Saidia SOMEONE',
  settingsTitle: 'Mipangilio na Data Ndogo',
  languageLabel: 'Lugha ya Programu',
  dataSaverLabel: 'Hali ya Kuhifadhi Data',
  signOut: 'Ondoka',
  circleNames: {
    'cant-sleep': 'Siwezi Kulala',
    'lonely-tonight': 'Mpweke Usiku Huu',
    mothers: 'Akina Mama',
    students: 'Wanafunzi',
    'pray-with-me': 'Omba Nami',
    'just-want-to-chat': 'Nataka Tu Kuzungumza',
  },
};

const pt: TranslationBundle = {
  ...en,
  tagline: 'Encontre alguem gentil para conversar. Nao e namoro. Gratis para sempre.',
  notDatingRule: 'Apenas gentileza · Sem namoro, nunca compartilhe OTP ou PIN',
  privateChat: 'Chat Privado',
  privateChatSub: 'Texto, voz e video 144p com uma pessoa gentil online',
  groupChat: 'Chat em Grupo',
  groupChatSub: 'Participe de Circulos de apoio para madrugadas, estudantes, maes e oracao',
  lockedGroupText: 'Voce tem {stars} de 1000 estrelas para desbloquear o Chat em Grupo',
  navHome: 'Inicio',
  navProfile: 'Perfil',
  navSupport: 'Apoiar',
  navSettings: 'Ajustes',
  continueGmail: 'Continuar com Gmail',
  continuePhone: 'Continuar com Telefone',
  levelProgress: 'Voce tem {current} de {target} estrelas para {next}',
  send: 'Enviar',
  report: 'Denunciar',
  next: 'Proximo',
  block: 'Bloquear',
  yes: 'Sim',
  no: 'Nao',
  supportedBy: 'Este Circulo e apoiado por {partner}',
  askPrivateTalk: 'Pedir Conversa Privada',
  supportSomeoneTitle: 'Apoiar SOMEONE',
  settingsTitle: 'Configuracoes e Economia de Dados',
  languageLabel: 'Idioma do App',
  dataSaverLabel: 'Modo Economia de Dados',
  signOut: 'Sair',
};

const hi: TranslationBundle = {
  ...en,
  tagline: 'Baat karne ke liye kisi nek insaan se milein. Dating nahi. Hamesha muft.',
  notDatingRule: 'Sirf daya aur saath · Koi dating nahi, kabhi OTP ya PIN share na karein',
  privateChat: 'Private Chat',
  privateChatSub: 'Ek nek insaan ke saath 1-se-1 text, voice aur 144p video',
  groupChat: 'Group Chat',
  groupChatSub: 'Raat ki tanhai, students, mothers aur prarthna Circles mein juden',
  lockedGroupText: 'Group Chat kholne ke liye aapke paas 1000 mein se {stars} stars hain',
  navHome: 'Home',
  navProfile: 'Profile',
  navSupport: 'Sahyog',
  navSettings: 'Settings',
  continueGmail: 'Gmail se judein',
  continuePhone: 'Phone se judein',
  levelProgress: '{next} tak pahunchne ke liye {target} mein se {current} stars hain',
  send: 'Bhejein',
  report: 'Report',
  next: 'Agla',
  block: 'Block',
  yes: 'Haan',
  no: 'Nahi',
  supportedBy: 'Is Circle ko {partner} ka sahyog prapt hai',
  askPrivateTalk: 'Private Baat ke liye Poochein',
  supportSomeoneTitle: 'SOMEONE ko Support Karein',
  settingsTitle: 'Settings aur Kam Data',
  languageLabel: 'App ki Bhasha',
  dataSaverLabel: 'Data Saver Mode',
  signOut: 'Log Out',
};

const es: TranslationBundle = {
  ...en,
  tagline: 'Encuentra a alguien amable con quien hablar. No es citas. Gratis siempre.',
  notDatingRule: 'Solo amabilidad · Sin citas, nunca compartas OTP o PIN',
  privateChat: 'Chat Privado',
  privateChatSub: 'Texto, voz y video 144p 1 a 1 con una persona amable en linea',
  groupChat: 'Chat Grupal',
  groupChatSub: 'Unete a Circulos de apoyo para desvelados, estudiantes, madres y oracion',
  lockedGroupText: 'Tienes {stars} de 1000 estrellas para desbloquear el Chat Grupal',
  navHome: 'Inicio',
  navProfile: 'Perfil',
  navSupport: 'Apoyar',
  navSettings: 'Ajustes',
  continueGmail: 'Continuar con Gmail',
  continuePhone: 'Continuar con Telefono',
  levelProgress: 'Tienes {current} de {target} estrellas para {next}',
  send: 'Enviar',
  report: 'Reportar',
  next: 'Siguiente',
  block: 'Bloquear',
  yes: 'Si',
  no: 'No',
  supportedBy: 'Este Circulo cuenta con el apoyo de {partner}',
  askPrivateTalk: 'Pedir Hablar en Privado',
  supportSomeoneTitle: 'Apoyar a SOMEONE',
  settingsTitle: 'Ajustes y Ahorro de Datos',
  languageLabel: 'Idioma de la App',
  dataSaverLabel: 'Modo Ahorro de Datos',
  signOut: 'Cerrar Sesion',
};

const fr: TranslationBundle = {
  ...en,
  tagline: 'Trouvez quelquun de bienveillant a qui parler. Pas de rencontres. Gratuit toujours.',
  notDatingRule: 'Bienveillance uniquement · Pas de drague, ne partagez jamais OTP ou PIN',
  privateChat: 'Chat Prive',
  privateChatSub: 'Texte, voix et video 144p en 1-a-1 avec une personne bienveillante',
  groupChat: 'Chat de Groupe',
  groupChatSub: 'Rejoignez des Cercles pour nuits blanches, etudiants, meres et priere',
  lockedGroupText: 'Vous avez {stars} sur 1000 etoiles pour debloquer le Chat de Groupe',
  navHome: 'Accueil',
  navProfile: 'Profil',
  navSupport: 'Soutenir',
  navSettings: 'Parametres',
  continueGmail: 'Continuer avec Gmail',
  continuePhone: 'Continuer par Telephone',
  levelProgress: 'Vous avez {current} sur {target} etoiles pour {next}',
  send: 'Envoyer',
  report: 'Signaler',
  next: 'Suivant',
  block: 'Bloquer',
  yes: 'Oui',
  no: 'Non',
  supportedBy: 'Ce Cercle est soutenu par {partner}',
  askPrivateTalk: 'Demander a Parler en Prive',
  supportSomeoneTitle: 'Soutenir SOMEONE',
  settingsTitle: 'Parametres et Donnees Reduites',
  languageLabel: 'Langue de lApplication',
  dataSaverLabel: 'Mode Economie de Donnees',
  signOut: 'Se Deconnecter',
};

const BUNDLES: Record<LanguageCode, TranslationBundle> = { en, sw, pt, hi, es, fr };

export function t(lang: LanguageCode): TranslationBundle {
  return BUNDLES[lang] || BUNDLES.en;
}

export function formatStr(template: string, vars: Record<string, string | number>): string {
  return Object.entries(vars).reduce(
    (acc, [k, v]) => acc.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v)),
    template
  );
}

export function shortLevelLabel(level: LevelName): string {
  if (level === 'Trusted SOMEONE') return 'Trusted';
  if (level === 'Group Unlock') return 'Group Unlock';
  if (level === 'Super SOMEONE') return 'Super SOMEONE';
  if (level === 'Guardian') return 'Guardian';
  return 'New SOMEONE';
}
