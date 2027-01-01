namespace DSP.Visualizers
{
  public enum ViewType
  {
    Signal,
    Spectr,
    Phase
  }

  public static class ViewTypeExtensions
  {
    #region Consts
    public const string SignalCaption = "Сигналы";
    public const string SpectrCaption = "Спектры";
    public const string PhaseCaption = "Фазы";
    public const string UndefinedCaption = "Неопознан";
    #endregion

    #region Methods
    public static string Caption(this ViewType viewType)
    {
      switch (viewType)
      {
        case ViewType.Signal: return SignalCaption;
        case ViewType.Spectr: return SpectrCaption;
        case ViewType.Phase: return PhaseCaption;
        default: return UndefinedCaption;
      }
    }
    #endregion
  }
}
