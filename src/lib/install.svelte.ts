interface InstallEvent extends Event { prompt: () => Promise<void> }

class Install {
	prompt = $state<InstallEvent | null>(null);
	listen() {
		const on = (e: Event) => { e.preventDefault(); this.prompt = e as InstallEvent; };
		window.addEventListener('beforeinstallprompt', on);
		return () => window.removeEventListener('beforeinstallprompt', on);
	}
	async run() { await this.prompt?.prompt(); this.prompt = null; }
}
export const install = new Install();
