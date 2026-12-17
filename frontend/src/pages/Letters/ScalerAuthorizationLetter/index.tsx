import { useQueryClient } from '@tanstack/react-query';
import { type FC } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import LetterOptionsPage from '../components/LetterOptionsPage';
import { signedLetter } from '../components/signedLetter';

import API from '@/services/APIs';

const ScalerAuthorizationLetterPage: FC = () => {
  const { scalerAuthorizationId } = useParams<{ scalerAuthorizationId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const letterId = Number(scalerAuthorizationId ?? 0);

  return (
    <LetterOptionsPage
      recordLabel={`Scaler Authorization ${letterId}`}
      recordPath={`/scaler-authorizations/view/${letterId}`}
      reportBaseName={`Scaler-Authorization-Letter-${letterId}`}
      letterId={letterId}
      signatureLabel="Show Scaler Authorization Signature"
      onBack={() => navigate(-1)}
      // The scaler's Authorizations tab shows "View Letter" from its saved list: drop it (every
      // scaler's, as only the authorization id is known here) so the new letter shows on return.
      onCreated={() => queryClient.removeQueries({ queryKey: ['scaler-authorizations'] })}
      createLetter={(id, payload, token) => API.scalerAuthorizations.createScalerAuthorizationLetter(id, signedLetter(payload), token)}
    />
  );
};

export default ScalerAuthorizationLetterPage;
