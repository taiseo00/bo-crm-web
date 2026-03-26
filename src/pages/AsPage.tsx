import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CreateIssueModal from '../components/CreateIssueModal';
import { StatusCode } from '../types';
import ksmartpiaLogo from '../assets/ksmartpialogo.png';

/** AS 등록 이슈에 고정 참조 배정 (API referenceIds = 로그인 userId) */
const AS_FIXED_REFERENCES: Array<{ id: string; name: string }> = [
  { id: 'taiseo', name: '민태서' },
//  { id: 'gusals072', name: '김현민' }, //테스트용
];

/**
 * /as — 비로그인 접수(참조자·연관 이슈 UI 제외, POST /api/issues/register/guest)
 */
const AsPage: React.FC = () => {
  const navigate = useNavigate();
  const [sessionKey, setSessionKey] = useState(0);

  return (
    <CreateIssueModal
      key={sessionKey}
      isOpen
      onClose={() => navigate('/login')}
      onGuestSuccess={() => setSessionKey((k) => k + 1)}
      guestMode
      variant="page"
      hideReferenceAssign
      hideRelatedIssues
      customTitle="AS 이슈 등록"
      titleLogoSrc={ksmartpiaLogo}
      hideBodyImageButton
      fixedReferences={AS_FIXED_REFERENCES}
      initialStatusCode={StatusCode.AS_REQUEST}
    />
  );
};

export default AsPage;
