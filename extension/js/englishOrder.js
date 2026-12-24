// The forum puts a long run of invisible characters (right-to-left marks and zero-width spaces)
// after the first word of every post. A right-to-left mark counts as a Hebrew letter, so in a line
// that starts in English the first word is shown last ("how are you Hi"). The run is left as it
// is, only wrapped in a <bdi>, so it has no say in the order of the words around it. When the
// forum doesn't put it in, nothing is changed.
(function () {
    'use strict';

    const RUN = /[\u200b\u200f]{8,}/;

    document.querySelectorAll('.content').forEach((content) => {
        if (!RUN.test(content.textContent)) return;

        const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
            const match = RUN.exec(node.data);
            if (!match || node.parentNode.closest('bdi, textarea')) continue;

            const run = node.splitText(match.index);
            run.splitText(match[0].length);
            const isolate = document.createElement('bdi');
            run.replaceWith(isolate);
            isolate.append(run);
            walker.currentNode = run; // on to the text after the run
        }
    });
})();
