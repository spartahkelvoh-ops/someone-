import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitSafetyReport } from '../utils/awards';

interface ReportModalProps {
  reporterId: string;
  reportedUid: string;
  reportedName: string;
  contextType: 'private_chat' | 'circle_message' | 'profile';
  contextId: string;
  messageExcerpt?: string;
  onClose: () => void;
  onSubmitted: () => void;
}

const PRESET_REASONS = [
  'Dating or flirting behavior',
  'Asked for OTP, PIN, or money',
  'Harassment or unkind speech',
  'Inappropriate or explicit content',
];

export const ReportModal: React.FC<ReportModalProps> = ({
  reporterId,
  reportedUid,
  reportedName,
  contextType,
  contextId,
  messageExcerpt = '',
  onClose,
  onSubmitted,
}) => {
  const [reason, setReason] = useState(PRESET_REASONS[0]);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const fullReason = notes.trim() ? `${reason}: ${notes.trim()}` : reason;
      await submitSafetyReport({
        reporterId,
        reportedUid,
        reportedName,
        contextType,
        contextId,
        messageExcerpt,
        reason: fullReason,
      });
      onSubmitted();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E5E0D8] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
            <Flag className="w-4 h-4 text-rose-600" />
            <span>Report {reportedName}</span>
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F1EFEA]"
          >
            <X className="w-5 h-5 text-[#52525B]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-2">
            {PRESET_REASONS.map((item) => (
              <label
                key={item}
                className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-sm ${
                  reason === item
                    ? 'border-[#0F5C5B] bg-[#0F5C5B]/5 font-medium text-[#18181B]'
                    : 'border-[#E5E0D8] text-[#52525B]'
                }`}
              >
                <input
                  type="radio"
                  name="reportReason"
                  value={item}
                  checked={reason === item}
                  onChange={() => setReason(item)}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>

          <textarea
            rows={2}
            maxLength={180}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional short detail for Admin & Guardians..."
            className="w-full p-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
          />

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[44px] rounded-xl bg-[#F1EFEA] text-sm font-semibold text-[#18181B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 min-h-[44px] rounded-xl bg-rose-600 text-white text-sm font-semibold hover:bg-rose-700 disabled:opacity-60"
            >
              {submitting ? 'Sending...' : 'Submit Report'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
