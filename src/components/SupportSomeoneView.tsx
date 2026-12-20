import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Building2, CheckCircle2, HeartHandshake, Mail, PlusCircle, ShieldCheck, Smartphone, Users, X } from 'lucide-react';
import { ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import { formatStr, t } from '../i18n';
import { CircleId, PartnerSponsor, PartnerType, SponsorshipType, UserPublic } from '../types';
import { CIRCLES } from '../utils/levels';

interface SupportSomeoneViewProps {
  profile: UserPublic;
  userEmail: string;
  partners: PartnerSponsor[];
}

const PARTNER_TYPES: PartnerType[] = [
  'Government',
  'Church',
  'School',
  'University',
  'Company',
  'NGO',
  'Hospital',
];

export const SupportSomeoneView: React.FC<SupportSomeoneViewProps> = ({
  profile,
  userEmail,
  partners,
}) => {
  const copy = t(profile.language);
  const isAdmin = userEmail.toLowerCase() === ADMIN_EMAIL;

  const [showContactForm, setShowContactForm] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [partnerType, setPartnerType] = useState<PartnerType>('Church');
  const [focus, setFocus] = useState<SponsorshipType>('circle');
  const [circleId, setCircleId] = useState<CircleId>('pray-with-me');
  const [contactEmail, setContactEmail] = useState(userEmail || '');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState('');

  // Admin quick add partner
  const [showAdminAdd, setShowAdminAdd] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerBadge, setNewPartnerBadge] = useState('SMC');
  const [newPartnerThankYou, setNewPartnerThankYou] = useState(
    'Supporting kindness and connection so nobody walks alone.'
  );

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgName.trim() || !contactEmail.trim() || message.trim().length < 5) return;
    setSubmitting(true);
    const inquiryId = `inq_${Date.now()}_${profile.uid.slice(0, 6)}`;
    try {
      await setDoc(doc(db, 'partner_inquiries', inquiryId), {
        id: inquiryId,
        submittedByUid: profile.uid,
        organizationName: orgName.trim().slice(0, 100),
        partnerType,
        sponsorshipFocus: focus,
        circleId: focus === 'circle' ? circleId : '',
        contactEmail: contactEmail.trim().slice(0, 160),
        message: message.trim().slice(0, 600),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setShowContactForm(false);
      setOrgName('');
      setMessage('');
      setSubmittedNotice('Thank you! Your message has been sent to the SOMEONE Partner Team.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `partner_inquiries/${inquiryId}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !newPartnerName.trim()) return;
    setSubmitting(true);
    const partnerId = `ptn_${Date.now()}`;
    try {
      await setDoc(doc(db, 'partners', partnerId), {
        id: partnerId,
        name: newPartnerName.trim().slice(0, 80),
        partnerType,
        sponsorshipType: focus,
        circleId: focus === 'circle' ? circleId : '',
        logoBadge: newPartnerBadge.trim().slice(0, 8) || 'PTN',
        thankYouMessage: newPartnerThankYou.trim().slice(0, 240),
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setShowAdminAdd(false);
      setNewPartnerName('');
      setSubmittedNotice('Active Partner sponsorship published.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `partners/${partnerId}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8">
      {/* Hero Banner */}
      <section className="bg-white border border-[#E5E0D8] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <p className="text-xs font-semibold text-[#0F5C5B] tracking-wide">
            Free Forever for Users · Zero Ads · Zero Data Selling
          </p>
          <h1 className="font-serif-warm text-2xl sm:text-4xl font-semibold text-[#18181B] leading-tight text-balance">
            {copy.supportSomeoneTitle}
          </h1>
          <p className="text-sm sm:text-base text-[#52525B] leading-relaxed">
            {copy.supportSomeoneLead}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowContactForm(true)}
            className="min-h-[48px] px-6 rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Mail className="w-4 h-4" />
            <span>{copy.contactPartnerTeam}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminAdd(true)}
              className="min-h-[44px] px-4 rounded-xl bg-[#F1EFEA] text-[#18181B] text-xs font-semibold hover:bg-[#E5E0D8] flex items-center justify-center gap-1.5"
            >
              <PlusCircle className="w-4 h-4 text-[#0F5C5B]" />
              <span>Admin: Publish Partner</span>
            </button>
          )}
        </div>
      </section>

      {submittedNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          <span>{submittedNotice}</span>
        </div>
      )}

      {/* How Partners Help */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-5 space-y-2">
          <Users className="w-5 h-5 text-[#0F5C5B]" />
          <h2 className="text-base font-semibold text-[#18181B]">Sponsor Circles</h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            A Church can sponsor Pray With Me. A School can sponsor Students. A University can sponsor Lonely Tonight. A Government can sponsor Mental Health Support.
          </p>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-5 space-y-2">
          <Smartphone className="w-5 h-5 text-[#0F5C5B]" />
          <h2 className="text-base font-semibold text-[#18181B]">Sponsor Data for Helpers</h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Partners fund mobile data bundles for Super SOMEONEs who spend their evenings comforting lonely newcomers.
          </p>
        </div>

        <div className="bg-white border border-[#E5E0D8] rounded-2xl p-5 space-y-2">
          <HeartHandshake className="w-5 h-5 text-[#0F5C5B]" />
          <h2 className="text-base font-semibold text-[#18181B]">Sponsor Rewards for Helpers</h2>
          <p className="text-xs text-[#52525B] leading-relaxed">
            100% of Partner contributions keep SOMEONE free forever and fund rewards for dedicated community helpers.
          </p>
        </div>
      </section>

      {/* Eligible Partner Types */}
      <section className="bg-[#F1EFEA]/70 border border-[#E5E0D8] rounded-2xl p-5 space-y-2">
        <p className="text-xs font-semibold text-[#18181B]">Who Can Partner With SOMEONE</p>
        <p className="text-sm text-[#52525B]">
          {PARTNER_TYPES.join(' · ')}
        </p>
      </section>

      {/* Active Partner Thank-You Wall */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-[#18181B]">{copy.partnerThankYouHeading}</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {partners
            .filter((p) => p.isActive)
            .map((partner) => {
              const circleTitle = partner.circleId
                ? copy.circleNames[partner.circleId as CircleId] || partner.circleId
                : '';
              return (
                <div
                  key={partner.id}
                  className="bg-white border border-[#E5E0D8] rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-11 h-11 rounded-xl bg-[#0F5C5B] text-white text-sm font-bold flex items-center justify-center shrink-0">
                      {partner.logoBadge}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#18181B] truncate">
                        {partner.name}
                      </h3>
                      <p className="text-xs text-[#52525B]">
                        {partner.partnerType} ·{' '}
                        {partner.sponsorshipType === 'circle' && circleTitle
                          ? formatStr(copy.supportedBy, { partner: partner.name }) +
                            ` (${circleTitle})`
                          : partner.sponsorshipType === 'data_for_helpers'
                          ? 'Data Bundles for Helpers'
                          : 'Rewards for Helpers'}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-[#52525B] leading-relaxed">
                    “{partner.thankYouMessage}”
                  </p>

                  <p className="text-[11px] font-medium text-[#0F5C5B] flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Thank you to {partner.name} for helping end loneliness</span>
                  </p>
                </div>
              );
            })}
        </div>
      </section>

      {/* Contact Partner Team Modal */}
      {showContactForm && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E0D8] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#18181B] flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#0F5C5B]" />
                <span>{copy.contactPartnerTeam}</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowContactForm(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F1EFEA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitInquiry} className="space-y-3">
              <input
                type="text"
                required
                maxLength={100}
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="Organization Name (e.g. St Mary Church)"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={partnerType}
                  onChange={(e) => setPartnerType(e.target.value as PartnerType)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                >
                  {PARTNER_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>

                <select
                  value={focus}
                  onChange={(e) => setFocus(e.target.value as SponsorshipType)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                >
                  <option value="circle">Sponsor a Circle</option>
                  <option value="data_for_helpers">Sponsor Data for Helpers</option>
                  <option value="rewards_for_helpers">Sponsor Rewards for Helpers</option>
                </select>
              </div>

              {focus === 'circle' && (
                <select
                  value={circleId}
                  onChange={(e) => setCircleId(e.target.value as CircleId)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                >
                  {CIRCLES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {copy.circleNames[c.id]}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="email"
                required
                maxLength={160}
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Official contact email"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />

              <textarea
                rows={3}
                required
                minLength={5}
                maxLength={600}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell Admin how your organization would like to support SOMEONE..."
                className="w-full p-3.5 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold hover:bg-[#0C4A49] disabled:opacity-60"
              >
                {submitting ? 'Sending...' : 'Send to Admin Partner Team'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin Add Partner Modal */}
      {isAdmin && showAdminAdd && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white max-w-md w-full rounded-2xl border border-[#E5E0D8] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#18181B]">Publish Active Partner</h2>
              <button
                type="button"
                onClick={() => setShowAdminAdd(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-[#F1EFEA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAdminCreatePartner} className="space-y-3">
              <input
                type="text"
                required
                value={newPartnerName}
                onChange={(e) => setNewPartnerName(e.target.value)}
                placeholder="Partner Name"
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={partnerType}
                  onChange={(e) => setPartnerType(e.target.value as PartnerType)}
                  className="min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                >
                  {PARTNER_TYPES.map((pt) => (
                    <option key={pt} value={pt}>
                      {pt}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  maxLength={6}
                  value={newPartnerBadge}
                  onChange={(e) => setNewPartnerBadge(e.target.value.toUpperCase())}
                  placeholder="Badge (e.g. SMC)"
                  className="min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                />
              </div>
              <select
                value={focus}
                onChange={(e) => setFocus(e.target.value as SponsorshipType)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              >
                <option value="circle">Sponsor Circle</option>
                <option value="data_for_helpers">Sponsor Data for Helpers</option>
                <option value="rewards_for_helpers">Sponsor Rewards for Helpers</option>
              </select>
              {focus === 'circle' && (
                <select
                  value={circleId}
                  onChange={(e) => setCircleId(e.target.value as CircleId)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
                >
                  {CIRCLES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {copy.circleNames[c.id]}
                    </option>
                  ))}
                </select>
              )}
              <textarea
                rows={2}
                value={newPartnerThankYou}
                onChange={(e) => setNewPartnerThankYou(e.target.value)}
                className="w-full p-3 rounded-xl border border-[#E5E0D8] bg-[#FAF9F7] text-sm"
              />
              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-xl bg-[#0F5C5B] text-white text-sm font-semibold"
              >
                Publish Partner
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
