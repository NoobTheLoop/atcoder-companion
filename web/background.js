console.log('BACKGROUND STARTED');

chrome.action.onClicked.addListener(async (tab) => {
    console.log('ICON CLICKED');

    if (!tab.id || !tab.url || !tab.url.startsWith('https://atcoder.jp/')) {
        console.log('Not an AtCoder tab; ignoring click.');
        return;
    }

    try {
        await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            files: ['content.js']
        });
    } catch (err) {
        console.log('Failed to inject content script:', err);
    }
});
