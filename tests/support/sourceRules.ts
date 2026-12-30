import ts from 'typescript';

/** Every module specifier a file imports or re-exports, including type-only and dynamic imports. */
export function importSpecifiers(source: string): string[] {
  return ts.preProcessFile(source, true, true).importedFiles.map((file) => file.fileName);
}

const bannedGlobals = new Set([
  'Date',
  'performance',
  'crypto',
  'setTimeout',
  'setInterval',
  'requestAnimationFrame',
]);

/** Uses of randomness, wall-clock time or timers that would make the simulation nondeterministic. */
export function nondeterministicUses(source: string): string[] {
  const file = ts.createSourceFile('source.ts', source, ts.ScriptTarget.Latest, true);
  const found: string[] = [];

  const visit = (node: ts.Node): void => {
    if (
      ts.isPropertyAccessExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'Math' &&
      node.name.text === 'random'
    ) {
      found.push('Math.random');
    } else if (ts.isIdentifier(node) && bannedGlobals.has(node.text) && !isMemberName(node)) {
      found.push(node.text);
    }

    ts.forEachChild(node, visit);
  };

  visit(file);
  return found;
}

function isMemberName(node: ts.Identifier): boolean {
  const { parent } = node;

  if (ts.isQualifiedName(parent)) {
    return parent.right === node;
  }

  return (
    (ts.isPropertyAccessExpression(parent) ||
      ts.isPropertyAssignment(parent) ||
      ts.isPropertySignature(parent) ||
      ts.isPropertyDeclaration(parent) ||
      ts.isMethodDeclaration(parent) ||
      ts.isMethodSignature(parent)) &&
    parent.name === node
  );
}
