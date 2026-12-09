import { afterEach, describe, expect, it, vi } from 'vitest';
import { initApp } from '../src/loading';
import type { AsyncState, BookSource } from '../src/loading';
import type { Book } from '../src/task1-types';
import { createTemporaryMessage } from '../src/temporary-message';

const book: Book = { id: 'b-1', title: 'Дюна', authors: ['Фрэнк Герберт'] };

describe('Асинхронная загрузка', () => {
  // Образец: проверка результата и взаимодействия с зависимостью.
  it('при успешной загрузке обращается к источнику один раз', async () => {
    const states: AsyncState<Book[]>[] = [];
    const source: BookSource = { load: vi.fn(async () => [book]) };

    await initApp(source, state => states.push(state));

    expect(source.load).toHaveBeenCalledTimes(1);
    expect(states).toEqual([
      { status: 'loading' },
      { status: 'success', data: [book] },
    ]);
  });

  // Задание 1: добавьте самостоятельный тест по требованиям README.
  it('не повторяет запрос автоматически после ошибки и загружает книгу при повторном запуске', async () => {
    const states: AsyncState<Book[]>[] = [];
    const load = vi.fn<() => Promise<Book[]>>()
      .mockRejectedValueOnce(new Error('Источник недоступен'))
      .mockResolvedValueOnce([book]);
    const source: BookSource = { load };

    await expect(initApp(source, state => states.push(state))).resolves.toBeUndefined();

    expect(load).toHaveBeenCalledTimes(1);
    expect(states).toEqual([
      { status: 'loading' },
      { status: 'error', message: 'Сбой сети. Не удалось загрузить книги.' },
    ]);

    await expect(initApp(source, state => states.push(state))).resolves.toBeUndefined();

    expect(load).toHaveBeenCalledTimes(2);
    expect(states).toEqual([
      { status: 'loading' },
      { status: 'error', message: 'Сбой сети. Не удалось загрузить книги.' },
      { status: 'loading' },
      { status: 'success', data: [book] },
    ]);
  });
});

describe('Временное сообщение', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  // Образец: синхронный обработчик таймера, виртуальное время.
  it('показывает сообщение сразу и очищает его через заданный интервал', () => {
    vi.useFakeTimers();
    const texts: string[] = [];
    const message = createTemporaryMessage(1000, text => texts.push(text));

    message.show(new Error('Ошибка A'));
    expect(texts).toEqual(['Ошибка A']);

    vi.advanceTimersByTime(1000);
    expect(texts).toEqual(['Ошибка A', '']);
  });

  // Задание 2: добавьте собственные тесты, руководствуясь контрактом README.
  // Не меняйте тесты-образцы. Сначала запускайте свои тесты на исходном модуле.
  it('сохраняет сообщение видимым до границы интервала и очищает ровно по его истечении (T2)', () => {
    vi.useFakeTimers();
    const texts: string[] = [];
    const message = createTemporaryMessage(3000, text => texts.push(text));

    message.show(new Error('Ошибка сети'));
    expect(texts).toEqual(['Ошибка сети']);

    vi.advanceTimersByTime(2999);
    expect(texts).toEqual(['Ошибка сети']);

    vi.advanceTimersByTime(1);
    expect(texts).toEqual(['Ошибка сети', '']);
  });

  it('продлевает время показа на полный интервал при повторном вызове show до истечения таймера (T3)', () => {
    vi.useFakeTimers();
    const texts: string[] = [];
    const message = createTemporaryMessage(3000, text => texts.push(text));

    message.show(new Error('Первая ошибка'));
    expect(texts).toEqual(['Первая ошибка']);

    vi.advanceTimersByTime(2000);
    message.show(new Error('Вторая ошибка'));
    expect(texts).toEqual(['Первая ошибка', 'Вторая ошибка']);

    // Момент, когда истёк бы первый таймер (3000 мс от старта): сообщение не должно очиститься
    vi.advanceTimersByTime(1000);
    expect(texts).toEqual(['Первая ошибка', 'Вторая ошибка']);

    // За 1 мс до истечения полного интервала второго сообщения (4999 мс от старта)
    vi.advanceTimersByTime(1999);
    expect(texts).toEqual(['Первая ошибка', 'Вторая ошибка']);

    // Ровно через 3000 мс после второго show (5000 мс от старта)
    vi.advanceTimersByTime(1);
    expect(texts).toEqual(['Первая ошибка', 'Вторая ошибка', '']);

    // После очистки лишних публикаций быть не должно
    vi.advanceTimersByTime(3000);
    expect(texts).toEqual(['Первая ошибка', 'Вторая ошибка', '']);
  });

  it('публикует «Неизвестная ошибка» для значений, не являющихся экземпляром Error (T4)', () => {
    vi.useFakeTimers();
    const texts: string[] = [];
    const message = createTemporaryMessage(2000, text => texts.push(text));

    message.show('Строковая ошибка');
    expect(texts).toEqual(['Неизвестная ошибка']);

    vi.advanceTimersByTime(2000);
    expect(texts).toEqual(['Неизвестная ошибка', '']);

    message.show({ message: 'Объект без прототипа Error' });
    expect(texts).toEqual(['Неизвестная ошибка', '', 'Неизвестная ошибка']);

    vi.advanceTimersByTime(2000);
    expect(texts).toEqual(['Неизвестная ошибка', '', 'Неизвестная ошибка', '']);
  });

  it('немедленно очищает сообщение при вызове clear и отменяет запланированный таймер (T5)', () => {
    vi.useFakeTimers();
    const texts: string[] = [];
    const message = createTemporaryMessage(3000, text => texts.push(text));

    message.show(new Error('Ошибка удаления'));
    expect(texts).toEqual(['Ошибка удаления']);

    vi.advanceTimersByTime(1000);
    message.clear();
    expect(texts).toEqual(['Ошибка удаления', '']);

    // По истечении исходного интервала старый таймер не должен публиковать пустую строку повторно
    vi.advanceTimersByTime(3000);
    expect(texts).toEqual(['Ошибка удаления', '']);
  });
});
