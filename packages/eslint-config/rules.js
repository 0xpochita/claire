import path from "node:path";

const KEBAB = "[a-z0-9]+(?:-[a-z0-9]+)*";
const DIRECTORY = new RegExp(
  `^(?:${KEBAB}|\\(${KEBAB}\\)|\\[{1,2}(?:\\.{3})?${KEBAB}\\]{1,2}|@${KEBAB}|_${KEBAB}|\\.${KEBAB})$`,
);
const FILE = new RegExp(`^${KEBAB}(?:\\.[a-z0-9]+)+$`);

const noComments = {
  meta: {
    type: "suggestion",
    messages: { comment: "Comments are not allowed. Express intent through naming." },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of context.sourceCode.getAllComments()) {
          context.report({ loc: comment.loc, messageId: "comment" });
        }
      },
    };
  },
};

const filenameCase = {
  meta: {
    type: "suggestion",
    messages: {
      file: "File name '{{name}}' must be kebab-case.",
      directory: "Directory name '{{name}}' must be kebab-case.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program(node) {
        const segments = path.relative(context.cwd, context.filename).split(path.sep);
        const name = segments.pop();
        if (!FILE.test(name)) {
          context.report({ node, messageId: "file", data: { name } });
        }
        for (const segment of segments) {
          if (!DIRECTORY.test(segment)) {
            context.report({ node, messageId: "directory", data: { name: segment } });
          }
        }
      },
    };
  },
};

export const repoPlugin = {
  rules: {
    "no-comments": noComments,
    "filename-case": filenameCase,
  },
};
