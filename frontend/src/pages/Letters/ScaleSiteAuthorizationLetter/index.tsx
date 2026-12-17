import { useQueryClient } from '@tanstack/react-query';
import { type FC } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import LetterOptionsPage from '../components/LetterOptionsPage';
import { signedLetter } from '../components/signedLetter';

import API from '@/services/APIs';

const ScaleSiteAuthorizationLetterPage: FC = () => {
  const { scaleSiteAuthorizationId } = useParams<{ scaleSiteAuthorizationId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const letterId = Number(scaleSiteAuthorizationId ?? 0);

  return (
    <LetterOptionsPage
      recordLabel={`Scale Site Authorization ${letterId}`}
      recordPath={`/scale-site-authorizations/view/${letterId}`}
      reportBaseName={`Scale-Site-Authorization-Letter-${letterId}`}
      letterId={letterId}
      signatureLabel="Show Scale Site Authorization Signature"
      onBack={() => navigate(-1)}
      // The scale site's Authorizations tab shows "View Letter" from its saved list: drop it (every
      // scale site's, as only the authorization id is known here) so the new letter shows on return.
      onCreated={() => queryClient.removeQueries({ queryKey: ['scale-site-authorizations'] })}
      createLetter={(id, payload, token) => API.scaleSiteAuthorizations.createScaleSiteAuthorizationLetter(id, signedLetter(payload), token)}
    />
  );
};

export default ScaleSiteAuthorizationLetterPage;
