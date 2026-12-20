import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { Ban, CheckCircle2, Flag, ShieldAlert, ShieldCheck, VolumeX } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { SafetyReport, SosAlert } from '../types';

export const GuardianDeskView: React.FC = () => {
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [sosAlerts, setSosAlerts] = useState<SosAlert[]>([]);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const qReports = query(
      collection(db, 'reports'),
      orderBy('createdAt', 'desc'),
      limit(40)
    );
    const unsubReports = onSnapshot(
      qReports,
      (snap) => setReports(snap.docs.map((d) => d.data() as SafetyReport)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
    );

    const qSos = query(
      collection(db, 'sos_alerts'),
      orderBy('createdAt', 'desc'),
      limit(30)
    );
    const unsubSos = onSnapshot(
      qSos,
      (snap) => setSosAlerts(snap.docs.map((d) => d.data() as SosAlert)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'sos_alerts')
    );

    return () => {
      unsubReports();
      unsubSos();
    };
  }, []);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 3000);
  };

  const handleModerateUser = async (uid: string, action: 'mute' | 'ban') => {
    if (!uid) return;
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...(action === 'mute' ? { isMuted: true } : { isBanned: true }),
        updatedAt: serverTimestamp(),
      });
      showNotice(action === 'mute' ? 'User muted in Circles.' : 'User removed from SOMEONE.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleResolveReport = async (reportId: string, status: 'reviewed' | 'actioned') => {
    try {
      await updateDoc(doc(db, 'reports', reportId), {
        status,
        updatedAt: serverTimestamp(),
      });
      showNotice(`Report marked ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `reports/${reportId}`);
    }
  };

  const handleResolveSos = async (alertId: string) => {
    try {
      await updateDoc(doc(db, 'sos_alerts', alertId), {
        status: 'resolved',
        updatedAt: serverTimestamp(),
      });
      showNotice('SOS alert resolved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sos_alerts/${alertId}`);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="bg-white border border-amber-300 rounded-2xl p-6 space-y-1">
        <h1 className="text-2xl font-bold text-[#18181B] flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-amber-600" />
          <span>Guardian & Admin Safety Desk</span>
        </h1>
        <p className="text-sm text-[#52525B]">
          Review silent triple-tap SOS alerts and safety reports to keep SOMEONE kind and safe.
        </p>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800">
          {notice}
        </div>
      )}

      {/* Silent SOS Alerts */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
          <ShieldAlert className="w-5 h-5 text-rose-600" />
          <span>Silent SOS Alerts ({sosAlerts.filter((s) => s.status === 'active').length} active)</span>
        </h2>

        {sosAlerts.length === 0 ? (
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-5 text-xs text-[#71717A]">
            No silent SOS alerts at this time.
          </div>
        ) : (
          <div className="space-y-2.5">
            {sosAlerts.map((alert) => (
              <div
                key={alert.id}
                className="bg-white border border-[#E5E0D8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#18181B]">
                    From {alert.senderName} · {alert.contextType} ({alert.status})
                  </p>
                  <p className="text-xs text-[#52525B]">
                    Room ID: {alert.contextId} {alert.otherUid ? `· Peer UID: ${alert.otherUid}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {alert.otherUid && (
                    <button
                      type="button"
                      onClick={() => handleModerateUser(alert.otherUid, 'ban')}
                      className="min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      <span>Remove Peer</span>
                    </button>
                  )}
                  {alert.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => handleResolveSos(alert.id)}
                      className="min-h-[40px] px-3 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Safety Reports */}
      <section className="space-y-3">
        <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
          <Flag className="w-5 h-5 text-rose-600" />
          <span>Safety Reports ({reports.filter((r) => r.status === 'open').length} open)</span>
        </h2>

        {reports.length === 0 ? (
          <div className="bg-white border border-[#E5E0D8] rounded-2xl p-5 text-xs text-[#71717A]">
            No safety reports submitted yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {reports.map((rep) => (
              <div
                key={rep.id}
                className="bg-white border border-[#E5E0D8] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-[#18181B]">
                    Reported: {rep.reportedName} · {rep.status}
                  </p>
                  <p className="text-xs text-[#52525B]">{rep.reason}</p>
                  {rep.messageExcerpt && (
                    <p className="text-xs text-[#71717A] italic">“{rep.messageExcerpt}”</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleModerateUser(rep.reportedUid, 'mute')}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold flex items-center gap-1"
                  >
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Mute</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleModerateUser(rep.reportedUid, 'ban')}
                    className="min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                  {rep.status === 'open' && (
                    <button
                      type="button"
                      onClick={() => handleResolveReport(rep.id, 'actioned')}
                      className="min-h-[40px] px-3 rounded-xl bg-[#0F5C5B] text-white text-xs font-semibold"
                    >
                      Mark Actioned
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
