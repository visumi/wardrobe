// Espera pelo estúdio: o logo com a "maré" do projeto playground, em cinza e branco.
import { VStack } from '@astryxdesign/core/Layout';
import { Text } from '@astryxdesign/core/Text';
import { VisuallyHidden } from '@astryxdesign/core/VisuallyHidden';

export function Loading() {
  return (
    <VStack className="loading" hAlign="center" vAlign="center">
      <VStack className="loading-logo" hAlign="center" vAlign="center" aria-hidden="true">泉</VStack>
      <VisuallyHidden><Text role="status">Abrindo o estúdio</Text></VisuallyHidden>
    </VStack>
  );
}
