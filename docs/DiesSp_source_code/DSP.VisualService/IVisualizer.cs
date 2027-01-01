using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DspService;

namespace DSP.VisualService
{
  /// <summary> Интерфейс визуализатора </summary>
  public interface IVisualizer
  {
    #region Properties
    /// <summary> Заголовочное имя визуализатора </summary>
    string VName { get; }

    /// <summary> Основная панель </summary>
    Panel MainPanel { get; }

    /// <summary> Состояние загруженности </summary>
    bool Started { get; set; }

    /// <summary> Иконка визуализатора </summary>
    Image Picture { get; }

    /// <summary> Тип визуализатора по размерности </summary>
    UnitType UnitType { get; }
    #endregion

    #region Methods
    /// <summary> Запуск визуализатора </summary>
    void Start(IEnumerable<AcsSeries> seriesList);

    /// <summary> Валидация списка акустик на входе визуализатора </summary>
    bool Validate(IEnumerable<AcsSeries> seriesList);

    /// <summary> Основной процесс визуализатора </summary>
    void Process();
    #endregion
  }
}