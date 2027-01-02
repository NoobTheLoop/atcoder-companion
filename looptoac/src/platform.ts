export function codeforcesContest(base: string) {
    const match = /^https:\/\/codeforces\.com\/(contest|gym|group\/[a-zA-Z0-9]+\/contest)\/([1-9]\d{0,9})$/.exec(base);
    if (match) {
        return (match[1] === 'gym' ? 'CF Gym ' : match[1] === 'contest' ? 'CF ' : 'CF Group ') + match[2];
    }
}

export function codechefContest(base: string) {
    const match = /^https:\/\/www\.codechef\.com\/([A-Z0-9][A-Z0-9_-]{0,39})$/.exec(base);
    if (match && match[1] !== 'PRACTICE') {
        return 'CC ' + match[1];
    }
}

// Only these task URLs may create files, receive a solution or produce official links.
export function taskInfo(raw: string) {
    const url = raw.replace(/[?#].*$/, '').replace(/\/$/, '');
    const at = /^https:\/\/atcoder\.jp\/contests\/([\w-]+)\/tasks\/([\w-]+)$/.exec(url);
    if (at) {
        const base = 'https://atcoder.jp/contests/' + at[1];
        return {
            platform: 'AtCoder' as const, url, contest: at[1], index: at[2],
            submit: base + '/submit?taskScreenName=' + at[2],
            mine: base + '/submissions/me', detail: (id: string) => base + '/submissions/' + id
        };
    }

    const cses = /^https:\/\/cses\.fi\/problemset\/task\/([1-9]\d{0,9})$/.exec(url);
    if (cses) {
        const base = 'https://cses.fi/problemset/';
        const index = cses[1];
        return {
            platform: 'CSES' as const, url: url + '/', contest: 'CSES', index,
            submit: base + 'submit/' + index + '/', mine: base + 'view/' + index + '/',
            detail: (id: string) => base + 'result/' + id + '/'
        };
    }

    // Practice and contest submissions have separate histories on CodeChef.
    const chef = /^(https:\/\/www\.codechef\.com(?:\/[A-Z0-9][A-Z0-9_-]{0,39})?)\/problems\/([A-Z0-9][A-Z0-9_-]{0,39})$/.exec(url);
    if (chef) {
        const [, base, index] = chef;
        const contest = base === 'https://www.codechef.com' ? 'CC' : codechefContest(base);
        if (!contest) { return; }
        return {
            platform: 'CodeChef' as const, url, contest, index,
            submit: base + '/submit/' + index, mine: url + '?tab=submissions',
            detail: (id: string) => 'https://www.codechef.com/viewsolution/' + id
        };
    }

    // Codeforces lists the same task in the archive and in the round.
    const path = url
        .replace(/^(https:\/\/codeforces\.com)\/problemset\/problem\/([1-9]\d*)\//, '$1/contest/$2/problem/')
        .replace(/^(https:\/\/codeforces\.com)\/problemset\/gymProblem\/([1-9]\d*)\//, '$1/gym/$2/problem/');
    const cf = /^(.*)\/problem\/([a-zA-Z][a-zA-Z0-9]{0,9})$/.exec(path);
    const contest = cf && codeforcesContest(cf[1]);
    if (!cf || !contest) {
        return;
    }
    const base = cf[1];
    const index = cf[2].toUpperCase();
    return {
        platform: 'Codeforces' as const, url: base + '/problem/' + index, contest, index,
        submit: base + '/submit', mine: base + '/my', detail: (id: string) => base + '/submission/' + id
    };
}
