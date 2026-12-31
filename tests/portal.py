"""Run Playwright against the actual static files and simulated, isolated API responses."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

def serve(route):
    url=route.request.url
    if not url.startswith('https://household.test/'):
        return route.abort()
    path=url.split('/',3)[3].split('?')[0]
    if path=='api/health':
        return route.fulfill(json={'database':True,'storage':True})
    if path=='api/operations':
        return route.fulfill(json={'accounts':3,'rev':4,'bytes':1024,'objects':1,'latest':'2026-01-01T00:00:00Z'})
    if path=='api/verify-backup':
        return route.fulfill(json={'rows':12,'files':2})
    if path.startswith('api/'):
        return route.fulfill(status=403,json={'error':'Access denied'})
    if '/' in path or '..' in path:
        return route.abort()
    return route.fulfill(path=Path('public')/(path or 'index.html'))

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('TEST_CHROME') or None)
    for width in [375,1440]:
        page=browser.new_page(viewport={'width':width,'height':860})
        page.set_default_timeout(4500)
        page.route('**/*',serve)
        page.goto('https://household.test/')
        page.get_by_label('Email').fill('test@example.test')
        page.get_by_label('Password').fill('sample')
        page.locator('#login button').click()
        page.get_by_text('Access denied').wait_for()
        page.get_by_text('Forgot password?').click()
        page.locator('#reset').wait_for()
        page.get_by_text('Return to sign in').click()
        page.get_by_text('FamilyHQ 6.7').click()
        page.locator('#verify').click()
        page.get_by_text('Verified 12 rows',exact=False).wait_for()
        page.locator('summary').click()
        page.locator('#monday').fill('2024-01-01')
        page.locator('#source').wait_for()
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.close()
        print('Passed browser width',width)
    browser.close()
