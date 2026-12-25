import Link from 'next/link';
import { SITE } from '@/lib/site';
import { guide } from '../guide';

export const metadata = guide(
  '/pt',
  'Software de Teclado AULA: Mude as Cores pelo Navegador',
  'Software grátis para teclados AULA F75, F87 e F99, direto no navegador: iluminação RGB, cor de cada tecla, remapeamento e macros. Mac, Windows e Linux, sem instalar driver.',
);

const SHORTCUTS = [
  ['Insert', 'Próximo efeito'],
  ['Delete', 'Próxima cor'],
  ['↑ / ↓', 'Mais ou menos brilho'],
  ['→ / ←', 'Efeito mais rápido ou mais lento'],
  ['Shift direito', 'Luzes laterais: próximo modo'],
  ['Shift esquerdo', 'Faixa ao lado do logo: próximo modo'],
  ['B', 'Mostrar a bateria'],
  ['1, 2 ou 3', 'Bluetooth (segure 3 segundos para parear)'],
  ['` (à esquerda do 1)', '2.4 GHz'],
  ['W', 'Modo Windows'],
  ['E', 'Modo Mac'],
  ['Win', 'Travar a tecla Windows'],
  ['Esc', 'Restaurar o padrão de fábrica (segure)'],
];

export default function Page() {
  return (
    <div lang="pt-BR">
      <h1>Software de teclado AULA</h1>
      <p>
        Um aplicativo grátis que faz o trabalho do driver da AULA direto no navegador. Funciona no Mac, no Windows e no Linux, sem instalar nada, com
        o F75, F87, F87 Pro e F99. O aplicativo está em inglês.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img src="/app.webp" width={1440} height={900} alt="Software de teclado AULA com o teclado em 3D e um efeito RGB" />

      <h2>Como usar</h2>
      <ol>
        <li>
          Abra <Link href="/">o aplicativo</Link> no Chrome ou no Edge, em um computador. Firefox e Safari não conseguem acessar o teclado.
        </li>
        <li>Conecte o adaptador 2.4 GHz ou pareie por Bluetooth. O adaptador é mais rápido. O cabo USB também é aceito, mas ainda não foi testado.</li>
        <li>Clique em Connect keyboard e escolha o seu teclado.</li>
        <li>Mude o que quiser e clique em Save.</li>
      </ol>

      <h2>Como mudar a cor sem software</h2>
      <p>
        No F87 e no F87 Pro, segure Fn e aperte Delete para mudar a cor, ou Insert para mudar o efeito. No F75 e no F99, é Fn com Tab ou com \. Os atalhos de
        fábrica do F87:
      </p>
      <table>
        <tbody>
          {SHORTCUTS.map(([key, does]) => (
            <tr key={key}>
              <th scope="row">Fn + {key}</th>
              <td>{does}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Como conectar por Bluetooth</h2>
      <p>
        Segure Fn e 1 por cerca de três segundos, até a luz piscar rápido. Depois escolha o teclado no Bluetooth do computador ou do celular. As teclas 2 e 3
        guardam outros dois aparelhos. É igual no F75, F87 e F99.
      </p>

      <h2>Como ver a bateria</h2>
      <p>Segure Fn e aperte B. No F75, a fileira de números acende: cada tecla vale cerca de 10%. No F87 e no F99, a faixa de luz mostra o nível.</p>

      <h2>Como resetar o teclado</h2>
      <p>Segure Fn e Esc por cerca de cinco segundos. As luzes, as teclas e os ajustes voltam ao padrão.</p>

      <h2>O software não detecta o teclado</h2>
      <ul>
        <li>Aperte qualquer tecla. O teclado não responde enquanto está dormindo.</li>
        <li>Use o adaptador 2.4 GHz e aperte Fn + ` para mudar para esse modo. O software da AULA não funciona por Bluetooth.</li>
        <li>Feche o driver da AULA e outras abas com o aplicativo aberto.</li>
        <li>
          No Linux, é preciso <Link href="/linux">liberar o acesso ao teclado</Link> (em inglês).
        </li>
      </ul>

      <h2>Funciona com teclado ABNT2?</h2>
      <p>
        Ainda não foi testado. O aplicativo foi feito para teclados com layout americano. Se você tem um ABNT2,{' '}
        <a href={`${SITE.repo}/issues`}>conte como foi no GitHub</a>.
      </p>

      <h2>É seguro?</h2>
      <p>
        Descobrimos como os teclados da AULA conversam por engenharia reversa do firmware de fábrica e do software da própria AULA. O aplicativo envia o mesmo
        tipo de configuração que esse software, e nunca mexe no firmware.
      </p>
      <p>
        Para não estragar o seu teclado, cada mudança no aplicativo passa por testes automáticos com o firmware do F87, rodando em um emulador. É um projeto
        independente, sem ligação com a AULA.
      </p>
    </div>
  );
}
