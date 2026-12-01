import { describe, expect, it } from 'vitest';
import { shareUrls } from './share';

const at = (href: string) => {
  const u = new URL(href);
  return { hostname: u.hostname, href: u.href, pathname: u.pathname };
};

describe('adresse à scanner avec un téléphone', () => {
  it('depuis localhost, on prend l’adresse du PC sur le Wi-Fi de la box en premier', () => {
    const urls = shareUrls(at('http://localhost:5173/'), ['http://172.20.0.1:5173/', 'http://10.8.0.2:5173/', 'http://192.168.1.175:5173/']);
    expect(urls).toEqual(['http://192.168.1.175:5173/', 'http://10.8.0.2:5173/', 'http://172.20.0.1:5173/']);
  });

  it('garde le chemin de la page', () => {
    expect(shareUrls(at('http://127.0.0.1:5173/jeu/index.html'), ['http://192.168.1.5:5173/'])).toEqual(['http://192.168.1.5:5173/jeu/index.html']);
  });

  it('page déjà ouverte avec une adresse réseau : on la garde telle quelle', () => {
    expect(shareUrls(at('http://192.168.1.175:5173/#x'), ['http://10.0.0.1:5173/'])).toEqual(['http://192.168.1.175:5173/']);
  });

  it('pas d’adresse réseau connue depuis localhost : rien à proposer', () => {
    expect(shareUrls(at('http://localhost:5173/'), [])).toEqual([]);
  });
});
