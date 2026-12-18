/** @type {import('next').NextConfig} */
import bundleAnalyzer from '@next/bundle-analyzer';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

const withBundleAnalyzer = bundleAnalyzer({
    enabled: process.env.ANALYZE === 'true',
});

const securityHeaders = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    ...(process.env.NODE_ENV === 'production'
        ? [
            { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
            {
                key: 'Content-Security-Policy',
                value: "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://www.sakugabooru.com https://sakugabooru.com https://www.google-analytics.com; media-src blob: https://www.sakugabooru.com https://sakugabooru.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com; font-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
            },
        ]
        : []),
];

const nextConfig = {
    poweredByHeader: false,
    // Titre et aperçu toujours dans le <head> : la même page gardée sert aux visiteurs et aux robots.
    htmlLimitedBots: /.*/,
    async redirects() {
        // Adresse de l'ancien site, encore connue de Google.
        return [{ source: '/login', destination: '/account', permanent: true },
            // Page « bientôt » retirée : les commentaires sont sous chaque clip.
            { source: '/community', destination: '/', permanent: true }];
    },
    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
        ];
    },
};

export default withBundleAnalyzer(nextConfig);

initOpenNextCloudflareForDev();
