import { useEffect, useState } from 'react';
import { getAppBridge } from './bridge';

const imageCache = new Map<string, Promise<string | null>>();

export function useAvatarImage(url: string | null | undefined): string | null {
	const [image, setImage] = useState<string | null>(null);

	useEffect(() => {
		setImage(null);
		if (!url) return;
		let active = true;
		let pending = imageCache.get(url);
		if (!pending) {
			pending = getAppBridge().getAvatarImage(url).catch(() => null);
			imageCache.set(url, pending);
			void pending.then(() => {
				imageCache.delete(url);
			});
		}
		void pending.then((result) => {
			if (active) setImage(result);
		});
		return () => { active = false; };
	}, [url]);

	return image;
}
