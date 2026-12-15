import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useComposer } from '@/components/composer/ComposerContext';

/** Legacy /compose route: opens the composer window over the Publish page. */
export default function Compose() {
  const { openComposer } = useComposer();
  useEffect(() => {
    openComposer();
  }, [openComposer]);
  return <Navigate to="/history" replace />;
}
