namespace DSP.Visualizers
{
  /// <summary> Тип курсора </summary>
  public enum CursorType
  {
    Free,   // свободный
    Peak,   // пик
    Row,    // ряд
    Band1,  // полоса 1
    Band2   // полоса 2
  }

  /// <summary> Блокировка графиков </summary>
  public enum ChartBlock
  {
    Free,
    Spectr,
    Phase
  }
}
