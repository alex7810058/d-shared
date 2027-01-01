using System;
using System.Collections.Generic;
using System.Drawing;
using System.Windows.Forms;
using DSP.DataService;
using DSP.DspService.Dsp;

namespace DSP.DspService
{
  /// <summary> Интерфейс обработчика </summary>
  public interface IProcessor : IComparable<IProcessor>, IComparable, IEquatable<IProcessor>
  {
    #region Properties
    /// <summary> Имя обработчика </summary>
    string ProcName { get; }
    
    /// <summary> Индекс иконки обработчика </summary>
    int ImageIndex { get; }

    /// <summary> Иконка обработчика </summary>
    Image Picture { get; }

    /// <summary> Тип расчета </summary>
    DspType DspType { get; }

    /// <summary> Содержит диалоговое окно настройки параметров </summary>
    bool HasParametersDlg { get; }

    /// <summary> Диалоговое окно настройки параметров </summary>
    Form ParametersDlg { get; }

    /// <summary> Словарь параметров </summary>
    DataDictionary Parameters { get; set; }

    /// <summary> Отображение результата </summary>
    string Description { get; }

    /// <summary> Коротокое отображение результата </summary>
    string ShortDescr { get; }
    #endregion
    
    #region Methods
    /// <summary> Извлечение параметров из маршрута </summary>
    void GetParametersFromRoute(Route route);

    /// <summary> Получение значений параметров из диалога настройки </summary>
    void GetParametersFromDlg(Form dlg);

    /// <summary> Запуск обработчика </summary>
    /// <param name="acsSeries">Входные данные</param>
    bool Start(AcsSeries acsSeries);

    /// <summary> Запуск обработчика </summary>
    /// <param name="acsSeries">Входные данные</param>
    /// <param name="tgtMode">Режим выходных данных</param>
    bool Start(AcsSeries acsSeries, AcsMode tgtMode);

    /// <summary> Запуск обработчика </summary>
    /// <param name="acsSeries">Входные данные</param>
    bool Start(List<AcsSeries> acsSeries);

    /// <summary> Проверка режима выходных данных </summary>
    bool CanProduce(AcsMode mode);

    /// <summary> Копирование обработчика </summary>
    IProcessor Copy();
    #endregion
  }
}
