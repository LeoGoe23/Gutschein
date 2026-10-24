'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase';
import useAuth from './useAuth';

const IS_DEV = process.env.NODE_ENV === 'development';

interface ProfileViewContext {
  effectiveUserId: string | null;
  authUserId: string | null;
  loading: boolean;
  isAdmin: boolean;
  isImpersonating: boolean;
  isReadonlyView: boolean;
  isDevMode: boolean;
}

export default function useProfileViewContext(): ProfileViewContext {
  const user = useAuth();
  const searchParams = useSearchParams();
  const [isLocalhost, setIsLocalhost] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [effectiveUserId, setEffectiveUserId] = useState<string | null>(null);
  const [isImpersonating, setIsImpersonating] = useState(false);

  const previewUserId = useMemo(() => searchParams.get('asUser'), [searchParams]);
  const devPreviewFlag = useMemo(() => searchParams.get('devPreview') === '1', [searchParams]);
  const canUseCustomerPreview = IS_DEV || isLocalhost;

  useEffect(() => {
    setIsLocalhost(window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
  }, []);

  useEffect(() => {
    const resolveView = async () => {
      if (!user) {
        setIsAdmin(false);
        setEffectiveUserId(null);
        setIsImpersonating(false);
        setLoading(false);
        return;
      }

      const defaultId = user.uid;
      const wantsPreview = Boolean(previewUserId && devPreviewFlag);

      try {
        const adminDoc = await getDoc(doc(db, 'users', defaultId));
        const isAdminUser = adminDoc.exists() && adminDoc.data().isAdmin === true;
        setIsAdmin(isAdminUser);

        if (!canUseCustomerPreview || !wantsPreview || previewUserId === defaultId) {
          setEffectiveUserId(defaultId);
          setIsImpersonating(false);
          return;
        }

        if (isAdminUser) {
          setEffectiveUserId(previewUserId);
          setIsImpersonating(true);
        } else {
          setEffectiveUserId(defaultId);
          setIsImpersonating(false);
        }
      } catch {
        setIsAdmin(false);
        setEffectiveUserId(defaultId);
        setIsImpersonating(false);
      } finally {
        setLoading(false);
      }
    };

    setLoading(true);
    resolveView();
  }, [user, previewUserId, devPreviewFlag, canUseCustomerPreview]);

  return {
    effectiveUserId,
    authUserId: user?.uid || null,
    loading,
    isAdmin,
    isImpersonating,
    isReadonlyView: isImpersonating,
    isDevMode: canUseCustomerPreview,
  };
}
