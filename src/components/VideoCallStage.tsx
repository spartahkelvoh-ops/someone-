import React, { useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  CheckCheck,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AvatarId, LevelName } from '../types';
import { TrackedMessage } from '../utils/messaging';
import {
  CallConnectionStatus,
  CameraFacing,
  formatVideoQualityLabel,
  getCallStatusText,
  getRemoteCameraStatusText,
  RemoteCameraStatus,
  VideoQuality,
} from '../utils/videoCall';
import { AvatarView, LevelMarker } from './AvatarView';
import { SoundWaveMeter } from './MediaPrepModal';

interface VideoCallStageProps {
  open: boolean;
  selfUid: string;
  selfName: string;
  selfAvatarId: AvatarId;
  selfPicture: string;
  selfLevel: LevelName;
  partnerName: string;
  partnerAvatarId: AvatarId;
  partnerPicture: string;
  partnerLevel: LevelName;
  partnerStars?: number;
  remoteVideoRef: React.RefObject<HTMLVideoElement | null>;
  localVideoRef: React.RefObject<HTMLVideoElement | null>;
  jitsiActive?: boolean;
  jitsiContainerRef?: React.RefObject<HTMLDivElement | null>;
  jitsiEmbedUrl?: string;
  showWaitingForRemote: boolean;
  callStatus: CallConnectionStatus;
  remoteCameraStatus: RemoteCameraStatus;
  voiceOnlyMode: boolean;
  videoFailedMessage: string;
  retryCount: number;
  askedCameraSent: boolean;
  peerAskedCameraOn: boolean;
  cameraEnabled: boolean;
  hasLocalVideoTrack: boolean;
  facingMode: CameraFacing;
  micMuted: boolean;
  micBlocked: boolean;
  speakerEnabled: boolean;
  remoteMicLevel: number;
  localMicLevel: number;
  videoQuality: VideoQuality;
  messages: TrackedMessage[];
  textInput: string;
  safetyWarning: string;
  onRemoteVideoMetricsUpdate: () => void;
  onTextInputChange: (val: string) => void;
  onSendText: (e: React.FormEvent) => void;
  onToggleCamera: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onSwitchCamera: () => void;
  onToggleQuality: () => void;
  onRetryVideo: () => void;
  onAskOtherCameraOn: () => void;
  onDismissPeerCameraAsk: () => void;
  onSwitchToVoiceOnly: () => void;
  onRetryMicPermission: () => void;
  onMinimizeStage: () => void;
  onEndCall: () => void;
}

export const VideoCallStage: React.FC<VideoCallStageProps> = ({
  open,
  selfUid,
  selfName,
  selfAvatarId,
  selfPicture,
  selfLevel,
  partnerName,
  partnerAvatarId,
  partnerPicture,
  partnerLevel,
  partnerStars,
  remoteVideoRef,
  localVideoRef,
  jitsiActive = false,
  jitsiContainerRef,
  jitsiEmbedUrl = '',
  showWaitingForRemote,
  callStatus,
  remoteCameraStatus,
  voiceOnlyMode,
  videoFailedMessage,
  retryCount,
  askedCameraSent,
  peerAskedCameraOn,
  cameraEnabled,
  hasLocalVideoTrack,
  facingMode,
  micMuted,
  micBlocked,
  speakerEnabled,
  remoteMicLevel,
  localMicLevel,
  videoQuality,
  messages,
  textInput,
  safetyWarning,
  onRemoteVideoMetricsUpdate,
  onTextInputChange,
  onSendText,
  onToggleCamera,
  onToggleMic,
  onToggleSpeaker,
  onSwitchCamera,
  onToggleQuality,
  onRetryVideo,
  onAskOtherCameraOn,
  onDismissPeerCameraAsk,
  onSwitchToVoiceOnly,
  onRetryMicPermission,
  onMinimizeStage,
  onEndCall,
}) => {
  const [chatDrawerOpen, setChatDrawerOpen] = useState(false);

  if (!open) return null;

  const isRemoteSpeaking = speakerEnabled && remoteMicLevel > 4;
  const callStatusLabel = getCallStatusText(callStatus);
  const remoteStatusLabel = getRemoteCameraStatusText(remoteCameraStatus);
  const jitsiVideoShowing = Boolean(jitsiActive && !voiceOnlyMode);
  const showFallbackCenter =
    voiceOnlyMode || (jitsiActive ? callStatus !== 'connected' : showWaitingForRemote);

  return (
    <div
      data-testid="remote-fullscreen-stage"
      role="region"
      aria-label={`Video call with ${partnerName}`}
      className="fixed inset-0 z-40 bg-[#0B1212] text-white flex flex-col overflow-hidden"
    >
      {/* Full-Screen FREE Jitsi Meet Video & Audio Layer (Big remote video + built-in bottom-right self PiP) */}
      {jitsiActive && (
        <div
          data-testid="jitsi-meet-stage"
          className={`absolute inset-0 w-full h-full z-10 transition-opacity duration-200 ${
            voiceOnlyMode ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div ref={jitsiContainerRef} data-testid="jitsi-meet-container" className="w-full h-full" />
          {jitsiEmbedUrl && (
            <iframe
              title={`Jitsi Meet call with ${partnerName}`}
              data-testid="jitsi-direct-iframe"
              src={jitsiEmbedUrl}
              allow="camera; microphone; autoplay; display-capture; fullscreen"
              className="w-full h-full border-0"
            />
          )}
        </div>
      )}

      {/* Local / Fallback Video Element (used in Test Mode preview when Jitsi is not mounted) */}
      {!jitsiActive && (
        <video
          ref={remoteVideoRef}
          data-testid="remote-video-el"
          autoPlay
          playsInline
          muted={true}
          onLoadedMetadata={onRemoteVideoMetricsUpdate}
          onLoadedData={onRemoteVideoMetricsUpdate}
          onPlaying={onRemoteVideoMetricsUpdate}
          onResize={onRemoteVideoMetricsUpdate}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            showFallbackCenter ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        />
      )}

      {/* Backdrop gradient when waiting / voice-only */}
      {showFallbackCenter && !jitsiVideoShowing && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#132424] via-[#0D1616] to-[#080E0E]"
        />
      )}

      {/* Foreground Full-Height Flex Layout (pointer-events-none lets user tap Jitsi video when live) */}
      <div className="relative z-20 flex flex-col h-full min-h-0 pointer-events-none">
        {/* Top Header: Partner Name, Waiting for friend / Connecting / Connected / Friend left, Sound Wave, Chat */}
        <div className="pointer-events-auto shrink-0 px-3 sm:px-6 pt-3 pb-3 bg-gradient-to-b from-black/80 via-black/45 to-transparent flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <AvatarView
              name={partnerName}
              avatarId={partnerAvatarId}
              profilePicture={partnerPicture}
              level={partnerLevel}
              size="sm"
              showPhoto={true}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white truncate">{partnerName}</span>
                <span
                  data-testid="remote-sound-wave"
                  className="inline-flex items-center gap-1.5"
                >
                  <SoundWaveMeter
                    level={remoteMicLevel}
                    active={speakerEnabled && remoteMicLevel > 2}
                    compact
                  />
                  {isRemoteSpeaking && (
                    <span className="text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                      Speaking
                    </span>
                  )}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/85">
                <span
                  data-testid="whatsapp-call-status"
                  className={`font-semibold ${
                    callStatus === 'connected'
                      ? 'text-emerald-300'
                      : callStatus === 'left'
                      ? 'text-rose-300'
                      : callStatus === 'waiting' || callStatus === 'ringing'
                      ? 'text-sky-300'
                      : 'text-amber-300'
                  }`}
                >
                  {callStatusLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  data-testid="remote-camera-status"
                  className={
                    remoteCameraStatus === 'off'
                      ? 'text-amber-300 font-medium'
                      : remoteCameraStatus === 'on'
                      ? 'text-emerald-300 font-medium'
                      : 'text-white/80'
                  }
                >
                  {remoteStatusLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>{voiceOnlyMode ? 'Voice Only' : formatVideoQualityLabel(videoQuality)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="btn-chat-drawer"
              onClick={() => setChatDrawerOpen((prev) => !prev)}
              className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                chatDrawerOpen
                  ? 'bg-[#0F5C5B] border-[#0F5C5B] text-white'
                  : 'bg-black/45 border-white/20 text-white hover:bg-black/65'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Text Chat</span>
            </button>

            <button
              type="button"
              data-testid="btn-minimize-video"
              onClick={onMinimizeStage}
              aria-label="Minimize call to full text chat"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-black/45 border border-white/20 text-white hover:bg-black/65 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Center Fallback Card when Remote Video is Waiting, OFF, or Voice Only */}
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-4 py-1 overflow-y-auto pointer-events-none">
          {showFallbackCenter && !jitsiVideoShowing && (
            <div
              data-testid="waiting-remote-video"
              className="pointer-events-auto max-w-xs w-full space-y-2.5 flex flex-col items-center text-center"
            >
              <div className="ring-4 ring-white/15 rounded-full">
                <AvatarView
                  name={partnerName}
                  avatarId={partnerAvatarId}
                  profilePicture={partnerPicture}
                  level={partnerLevel}
                  size="lg"
                  showPhoto={true}
                />
              </div>

              <div className="space-y-0.5">
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-white tracking-tight">
                    {partnerName}
                  </h2>
                  {typeof partnerStars === 'number' && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 tabular-nums">
                      <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                      {partnerStars.toLocaleString()}
                    </span>
                  )}
                </div>
                <p className="text-xs font-semibold text-emerald-300">
                  {callStatusLabel} · {partnerLevel}
                </p>
              </div>

              {/* 10s Auto-Switch Message or Remote Camera Status */}
              {videoFailedMessage && (
                <div
                  data-testid="video-failed-voice-banner"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>{videoFailedMessage}</span>
                </div>
              )}

              <div
                data-testid="waiting-status-box"
                className={`w-full px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-medium space-y-0.5 ${
                  remoteCameraStatus === 'off'
                    ? 'bg-amber-500/15 border-amber-400/35 text-amber-200'
                    : remoteCameraStatus === 'voice_only'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-white/10 border-white/15 text-emerald-200'
                }`}
              >
                <p>{remoteStatusLabel}</p>
                {!voiceOnlyMode ? (
                  <p className="text-[11px] text-white/70 font-normal">
                    Voice & text active · Auto-switches to Voice Only if video fails in 10s
                    {retryCount > 0 ? ` · Retries (${retryCount})` : ''}
                  </p>
                ) : (
                  <p className="text-[11px] text-white/75 font-normal">
                    Voice & text stay active · Tap Retry Video anytime
                  </p>
                )}
              </div>

              {/* Actions: Retry Video + Voice Only + Ask Camera ON */}
              <div className="w-full space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="btn-retry-video"
                    onClick={onRetryVideo}
                    className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#18181B] text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                    <span>Retry Video</span>
                  </button>

                  <button
                    type="button"
                    data-testid="btn-switch-voice-only"
                    onClick={onSwitchToVoiceOnly}
                    aria-pressed={voiceOnlyMode}
                    className={`min-h-[44px] px-3 rounded-xl text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      voiceOnlyMode
                        ? 'bg-emerald-700 border border-emerald-400'
                        : 'bg-[#0F5C5B] hover:bg-[#0C4A49]'
                    }`}
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" />
                    <span>Voice Only</span>
                  </button>
                </div>

                {!voiceOnlyMode && (
                  <button
                    type="button"
                    data-testid="btn-ask-camera-on"
                    onClick={onAskOtherCameraOn}
                    className={`w-full min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors ${
                      askedCameraSent
                        ? 'bg-emerald-600/80 border-emerald-400 text-white'
                        : 'bg-white/15 border-white/25 hover:bg-white/25 text-white'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {askedCameraSent
                        ? `Asked ${partnerName} to turn ON camera`
                        : 'Ask other user to turn ON camera'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Lower Stack: Incoming Camera Ask Banner + Small Bottom-Right Self PiP + Text Chat Drawer + Controls Dock */}
        <div className="shrink-0 flex flex-col">
          {/* Prompt when peer asks you to turn ON your camera */}
          {peerAskedCameraOn && (
            <div
              data-testid="peer-asked-camera-banner"
              className="pointer-events-auto mx-3 sm:mx-auto sm:max-w-lg mb-2 px-3.5 py-2.5 rounded-xl bg-amber-500 text-[#18181B] shadow-lg flex flex-wrap items-center justify-between gap-2"
            >
              <span className="text-xs font-bold">
                {partnerName} asked you to turn ON your camera
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="btn-accept-ask-camera"
                  onClick={() => {
                    onDismissPeerCameraAsk();
                    if (voiceOnlyMode) {
                      onRetryVideo();
                    } else if (!cameraEnabled) {
                      onToggleCamera();
                    }
                  }}
                  className="min-h-[34px] px-3 rounded-lg bg-[#0F5C5B] text-white text-xs font-semibold"
                >
                  Turn ON Camera
                </button>
                <button
                  type="button"
                  onClick={onDismissPeerCameraAsk}
                  aria-label="Dismiss camera request"
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-black/10 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* SMALL Self-View Picture-in-Picture in Bottom-Right Corner (shown in fallback/Test Mode when Jitsi PiP is not mounted) */}
          {!voiceOnlyMode && !jitsiActive && (
            <div className="px-3 sm:px-6 pb-2 flex justify-end pointer-events-none">
              <div
                data-testid="local-pip-video"
                aria-label="Your camera preview"
                className="pointer-events-auto relative w-24 h-32 sm:w-36 sm:h-48 rounded-2xl overflow-hidden border border-white/30 bg-[#18181B] shadow-2xl"
              >
                <video
                  ref={localVideoRef}
                  data-testid="local-video-el"
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${cameraEnabled && hasLocalVideoTrack ? 'opacity-100' : 'opacity-0'}`}
                />

                {(!cameraEnabled || !hasLocalVideoTrack) && (
                  <div
                    data-testid="local-pip-camera-off"
                    className="absolute inset-0 flex flex-col items-center justify-center p-1.5 text-center bg-[#1E2424] gap-1"
                  >
                    <AvatarView
                      name={selfName}
                      avatarId={selfAvatarId}
                      profilePicture={selfPicture}
                      level={selfLevel}
                      size="sm"
                      showPhoto={false}
                    />
                    <span className="text-[10px] font-semibold text-white/85 flex items-center gap-1 whitespace-nowrap">
                      <CameraOff className="w-3 h-3 text-rose-400 shrink-0" />
                      <span>Camera OFF</span>
                    </span>
                  </div>
                )}

                <div className="absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
                  <span className="text-[10px] font-semibold bg-black/70 text-white px-1.5 py-0.5 rounded">
                    You
                  </span>
                  {!micMuted && !micBlocked && (
                    <SoundWaveMeter level={localMicLevel} active={true} compact />
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Collapsible Text Chat Drawer (Always works even if video fails) */}
          {chatDrawerOpen && (
            <div
              data-testid="video-chat-drawer"
              className="pointer-events-auto mx-3 sm:mx-auto sm:max-w-lg w-[calc(100%-1.5rem)] mb-2 rounded-2xl bg-[#FAF9F7] text-[#18181B] border border-[#E5E0D8] shadow-2xl overflow-hidden flex flex-col max-h-[34vh]"
            >
              <div className="px-3.5 py-2 border-b border-[#E5E0D8] bg-white flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-bold text-[#18181B] truncate">
                    Chat with {partnerName}
                  </span>
                  <LevelMarker level={partnerLevel} />
                </div>
                <button
                  type="button"
                  onClick={() => setChatDrawerOpen(false)}
                  aria-label="Close quick chat drawer"
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-[#F1EFEA]"
                >
                  <X className="w-4 h-4 text-[#52525B]" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {messages.slice(-12).map((msg) => {
                  const isMe = msg.senderId === selfUid;
                  return (
                    <div key={msg.id} className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[84%] rounded-xl px-3 py-1.5 text-xs leading-relaxed ${
                          isMe
                            ? 'bg-[#0F5C5B] text-white'
                            : 'bg-white border border-[#E5E0D8] text-[#18181B]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                      </div>
                      {isMe && (
                        <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-[#52525B]">
                          {msg.deliveryStatus === 'sending' ? (
                            <>
                              <Check className="w-3 h-3" />
                              <span>Sending</span>
                            </>
                          ) : (
                            <>
                              <CheckCheck className="w-3 h-3 text-[#0F5C5B]" />
                              <span>Delivered</span>
                            </>
                          )}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {safetyWarning && (
                <div className="px-3 py-1.5 bg-rose-50 text-rose-700 text-[11px] font-medium">
                  {safetyWarning}
                </div>
              )}

              <form
                onSubmit={onSendText}
                className="p-2 border-t border-[#E5E0D8] bg-white flex items-center gap-2"
              >
                <input
                  type="text"
                  data-testid="video-chat-input"
                  value={textInput}
                  onChange={(e) => onTextInputChange(e.target.value)}
                  placeholder="Write something kind..."
                  className="flex-1 min-h-[40px] px-3 rounded-xl border border-[#E5E0D8] text-xs focus:outline-none focus:border-[#0F5C5B]"
                />
                <button
                  type="submit"
                  data-testid="video-chat-send"
                  disabled={!textInput.trim()}
                  aria-label="Send message"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#0F5C5B] text-white flex items-center justify-center disabled:opacity-40"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}

          {/* Bottom Floating Controls Dock */}
          <div className="pointer-events-auto px-3 sm:px-6 pb-4 pt-3 bg-gradient-to-t from-black/90 via-black/65 to-transparent space-y-2">
            {micBlocked && (
              <button
                type="button"
                data-testid="video-mic-blocked-banner"
                onClick={onRetryMicPermission}
                className="w-full max-w-2xl mx-auto min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-600/90 hover:bg-rose-600 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>Mic Blocked Tap to Allow</span>
              </button>
            )}

            <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-center gap-2">
              {!voiceOnlyMode && (
                <button
                  type="button"
                  data-testid="btn-camera-toggle"
                  onClick={onToggleCamera}
                  aria-pressed={cameraEnabled}
                  className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    cameraEnabled
                      ? 'bg-white/15 border-white/25 text-white hover:bg-white/25'
                      : 'bg-rose-600 border-rose-500 text-white hover:bg-rose-700'
                  }`}
                >
                  {cameraEnabled ? <Camera className="w-4 h-4" /> : <CameraOff className="w-4 h-4" />}
                  <span>{cameraEnabled ? 'Camera ON' : 'Camera OFF'}</span>
                </button>
              )}

              <button
                type="button"
                data-testid="btn-mic-toggle"
                onClick={onToggleMic}
                aria-pressed={!micMuted}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  !micMuted
                    ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700'
                    : 'bg-rose-600 border-rose-500 text-white hover:bg-rose-700'
                }`}
              >
                {!micMuted ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
                <span>{!micMuted ? 'Mic ON' : 'Mic OFF'}</span>
              </button>

              <button
                type="button"
                data-testid="btn-speaker-toggle"
                onClick={onToggleSpeaker}
                aria-pressed={speakerEnabled}
                className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  speakerEnabled
                    ? 'bg-[#0F5C5B] border-[#0F5C5B] text-white hover:bg-[#0C4A49]'
                    : 'bg-rose-600 border-rose-500 text-white hover:bg-rose-700'
                }`}
              >
                {speakerEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{speakerEnabled ? 'Speaker ON' : 'Speaker OFF'}</span>
              </button>

              {!voiceOnlyMode && (
                <button
                  type="button"
                  data-testid="btn-switch-camera"
                  onClick={onSwitchCamera}
                  className="min-h-[44px] px-3 rounded-xl border border-white/25 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>Switch Camera</span>
                </button>
              )}

              {!voiceOnlyMode && (
                <button
                  type="button"
                  data-testid="btn-quality-toggle"
                  onClick={onToggleQuality}
                  aria-label={`Video quality ${formatVideoQualityLabel(videoQuality)}, tap to switch`}
                  className="min-h-[44px] px-3 rounded-xl border border-white/25 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4 text-amber-300" />
                  <span>{videoQuality === '144p' ? 'Low 144p → 720p WiFi' : 'High 720p → 144p'}</span>
                </button>
              )}

              {!showFallbackCenter && (
                <button
                  type="button"
                  data-testid="btn-dock-voice-only"
                  onClick={onSwitchToVoiceOnly}
                  className="min-h-[44px] px-3 rounded-xl border border-white/25 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  <span>Voice Only</span>
                </button>
              )}

              {/* 1 Clear End Call Button */}
              <button
                type="button"
                data-testid="btn-end-call"
                onClick={onEndCall}
                aria-label="End call"
                className="min-h-[44px] px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End Call</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
