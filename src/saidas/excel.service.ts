import { mkdir } from 'node:fs/promises';
import { Injectable } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { Alvo } from '../scraper/alvo';
import { ItemExtraido } from '../scraper/scraper.service';

/** Grava os itens coletados num .xlsx, uma linha por item. */
@Injectable()
export class ExcelService {
  /**
   * @param agora data e hora usadas no nome do arquivo (os testes fixam uma).
   * @returns o caminho do arquivo criado.
   */
  async salvar(alvo: Alvo, itens: ItemExtraido[], agora: Date = new Date()): Promise<string> {
    await mkdir('exports', { recursive: true });
    // Data e hora no nome: duas coletas no mesmo dia não se sobrescrevem.
    const caminho = `exports/${alvo.nome}_${carimbo(agora)}.xlsx`;

    const planilha = new Workbook();
    const aba = planilha.addWorksheet(alvo.nome);
    // Uma coluna por campo, na ordem do alvo; key liga a coluna à chave em dados.
    aba.columns = alvo.campos.map((campo) => ({ header: campo.nome, key: campo.nome }));
    for (const item of itens) aba.addRow(item.dados);

    await planilha.xlsx.writeFile(caminho);
    return caminho;
  }
}

// "2026-12-20_15-30-45", na hora local (é o que a pessoa vê no relógio).
function carimbo(data: Date): string {
  const dois = (n: number) => String(n).padStart(2, '0');
  return (
    `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}` +
    `_${dois(data.getHours())}-${dois(data.getMinutes())}-${dois(data.getSeconds())}`
  );
}
