import { useSyncExternalStore } from 'react';

const query = '(max-width: 899px)';

/** True when the side panels should become drawers. */
export const useNarrow = () =>
  useSyncExternalStore(
    (notify) => {
      const media = matchMedia(query);
      media.addEventListener('change', notify);
      return () => media.removeEventListener('change', notify);
    },
    () => matchMedia(query).matches,
  );
