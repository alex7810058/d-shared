using System;
using System.Windows.Forms;

namespace DSP.Processors.Common
{
  /// <summary> Диалог настройки параметров вырезания области </summary>
  internal partial class CutRegionDlg : Form
  {
    #region Consts
    private static readonly int[] Sizes = {200, 400, 800, 1600, 2000, 3200, 4000, 6400,
                                            8000, 12800, 16000, 25600, 32000, 51200, 64000};
    public const int MinRegionSize = 20; // минимальный размер области
    public const DataSourceUpdateMode OnChanged = DataSourceUpdateMode.OnPropertyChanged;
    #endregion

    #region Fields
    private int _leftPoint;   // Левая точка выбранной области
    private int _rightPoint;  // Правая точка выбранной области
    private bool _fixRight;   // Флаг фиксированной правой точки области
    private int _regionSize;  // Размер выбранной области в точках
    private int _sizeIndex;   // Индекс размера в выпадающем списке
    #endregion
    
    #region Constructors
    public CutRegionDlg(int leftPoint, int regionSize)
    {
      InitializeComponent();
      InitializeEventHandlers();
      InitializeDataBindings();
      foreach (var size in Sizes)
        cbRegionSize.Items.Add(size);
      _leftPoint = LeftPoint = leftPoint;
      _regionSize = RegionSize = regionSize;
      _sizeIndex = GetSizeIdx(_regionSize);
      _rightPoint = _regionSize + _leftPoint - 1;
      _fixRight = false;
    }

    private void InitializeEventHandlers()
    {
      btCancel.Click += (s, e) => Close();      // Закрытие диалога без сохранения
      btOK.Click += (s, e) => CloseWithSave();  // Закрытие диалога с сохранением параметров
      // Закрытие диалога по нажатию Ctrl+Enter
      KeyUp += (s, e) => { if (e.KeyCode == Keys.Enter && e.Modifiers == Keys.Control) CloseWithSave(); };
    }

    private void InitializeDataBindings()
    {
      numRegionSize.DataBindings.Add("Value", this, "ValueNumRegionSize", false, OnChanged);
      numLeftPoint.DataBindings.Add("Value", this, "ValueNumLeftPoint", false, OnChanged);
      numRightPoint.DataBindings.Add("Value", this, "ValueNumRightPoint", false, OnChanged);
      chbFixRight.DataBindings.Add("Checked", this, "CheckedChbFixRight", false, OnChanged);
      cbRegionSize.DataBindings.Add("SelectedIndex", this, "SelectedIndexCbRegionSize", false, OnChanged);
    }
    #endregion

    #region Properties
    /// <summary> Левая точка выбранной области </summary>
    public int LeftPoint { get; private set; }

    /// <summary> Размер выбранной области в точках </summary>
    public int RegionSize { get; private set; }
    #endregion

    #region UI Properties
    public decimal ValueNumLeftPoint
    {
      get { return _leftPoint; }
      set
      {
        if (_fixRight)
        {
          _leftPoint = Math.Min((int)value, _rightPoint);
          _regionSize = _rightPoint - _leftPoint + 1;
          _sizeIndex = GetSizeIdx(_regionSize);
        }
        else
        {
          _leftPoint = (int)value;
          _rightPoint = _regionSize + _leftPoint - 1;
        }
      }
    }

    public decimal ValueNumRightPoint
    {
      get { return _rightPoint; }
      set
      {
        _rightPoint = Math.Max((int)value, _leftPoint);
        _regionSize = _rightPoint - _leftPoint + 1;
      }
    }

    public decimal ValueNumRegionSize
    {
      get { return _regionSize; }
      set
      {
        if (CheckedChbFixRight)
        {
          _regionSize = Math.Min((int)value, _rightPoint + 1);
          _leftPoint = _rightPoint - _regionSize + 1;
        }
        else
        {
          _regionSize = (int)value;
          _rightPoint = _regionSize + _leftPoint - 1;
        }
        _sizeIndex = GetSizeIdx(_regionSize);
      }
    }

    public bool CheckedChbFixRight
    {
      get { return _fixRight; }
      set
      {
        _fixRight = value;
        numRightPoint.Enabled = !_fixRight;
      }
    }

    public int SelectedIndexCbRegionSize
    {
      get { return _sizeIndex; }
      set
      {
        _sizeIndex = value;
        if (_sizeIndex > -1)
          ValueNumRegionSize = Sizes[_sizeIndex];
      }
    }
    #endregion

    #region Methods
    /// <summary> Получение индекса в списке по размеру области </summary>
    private int GetSizeIdx(int size)
    {
      for (var idx = 0; idx < Sizes.Length; idx++)
        if (Sizes[idx] >= size) return idx;
      return 0;
    }

    /// <summary> Закрытие диалога с сохранением параметров </summary>
    private void CloseWithSave()
    {
      LeftPoint = _leftPoint;
      RegionSize = _regionSize;
      DialogResult = DialogResult.OK;
      Close();
    }
    #endregion

    #region Event Handlers
    private void CutSignalRegionDlg_Load(object sender, EventArgs e)
    {
      _sizeIndex = GetSizeIdx(_regionSize);
      ValueNumLeftPoint = _leftPoint;
      CheckedChbFixRight = false;
    }
    #endregion
  }
}
