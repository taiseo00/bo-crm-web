import React from 'react';
import { useNavigate } from 'react-router-dom';
import CreateIssueModal from '../components/CreateIssueModal';
import { StatusCode } from '../types';

/** AS 등록 이슈에 고정 참조 배정 (API referenceIds = 로그인 userId) */
const AS_FIXED_REFERENCES: Array<{ id: string; name: string }> = [
  { id: 'gusals072', name: '김현민' },
];

/**
 * /as — 이슈 등록(참조자 배정·연관 이슈 링크 제외)
 */
const AsPage: React.FC = () => {
  const navigate = useNavigate();

  return (
    <CreateIssueModal
      isOpen
      onClose={() => navigate('/issues')}
      variant="page"
      hideReferenceAssign
      hideRelatedIssues
      customTitle="AS 이슈 등록"
      fixedReferences={AS_FIXED_REFERENCES}
      initialStatusCode={StatusCode.AS_REQUEST}
    />
  );
};

export default AsPage;
