import test from 'node:test';
import assert from 'node:assert/strict';
import {substackEmbedURL} from '../../js/newsletter.js';
import {renderChrome,syncChromeHTML} from '../../js/chrome.js';
import {journalHTML} from './editorial.mjs';
test('newsletter embeds accept only HTTPS publication hosts and discard paths, credentials and injected attributes',()=>{
 assert.equal(substackEmbedURL('https://japansterdam.substack.com/subscribe?next=elsewhere#x'),'https://japansterdam.substack.com/embed');
 for(const value of ['javascript:alert(1)','https://substack.com.evil.example','https://evil.example/embed','https://user:secret@other.substack.com','https://other.substack.com:8443','https://evil.example/" onload="x'])assert.equal(substackEmbedURL(value),'https://japansterdam.substack.com/embed');
});
test('Journal signup stays on the current page and shares the one footer form',()=>{
 const page=journalHTML({site:{substack:'https://japansterdam.substack.com/'},journal:{articles:[]}},[]);
 const footer=renderChrome('journal.html',{substack:'https://japansterdam.substack.com/'}).footerHTML();
 assert.match(page.html,/href="#newsletter"/);assert.match(footer,/id="newsletter"/);
 assert.equal((footer.match(/<iframe\b/g)||[]).length,2);assert.match(footer,/loading="lazy"/);
 assert.match(footer,/sandbox="allow-forms allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"/);
 assert(!footer.includes('allow-top-navigation'));assert(!footer.includes('<form'));
});
test('custom newsletter has the published embed and retains an official form for blocked scripts; checkout uses only the official embed',()=>{
 const custom=renderChrome('shop.html').footerHTML();
 assert.match(custom,/data-supascribe-embed-id="932458690987"/);
 assert.match(custom,/class="newsletter-fallback"/);
 assert.match(custom,/class="newsletter-fallback" hidden/);
 assert.match(custom,/data-newsletter-loading/);
 assert.match(custom,/<noscript>[\s\S]*<iframe/);
 assert(!custom.includes('Sign up for the newsletter'));
 assert.match(custom,/https:\/\/japansterdam.substack.com\/embed/);
 const checkout=renderChrome('checkout.html').footerHTML();
 assert(!checkout.includes('data-supascribe'));
 assert.match(checkout,/<iframe\b/);
});

test('static entry pages get current shared chrome before scripts run, with a safe checkout fallback',()=>{
 const old='<header id="site-header">Old menu</header><main>Keep page content</main><footer id="site-footer">Old footer</footer>';
 const html=syncChromeHTML(old,'checkout.html');
 assert.match(html,/Free newsletter. Unsubscribe anytime./);assert.match(html,/Keep page content/);
 assert(!html.includes('Old footer'));assert(!html.includes('Old menu'));assert(!html.includes('data-supascribe'));
 assert.match(html,/<iframe/);assert.match(html,/href="\/bag.html"/);
});
