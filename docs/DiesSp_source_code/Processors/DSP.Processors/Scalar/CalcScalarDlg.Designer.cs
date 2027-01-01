namespace DSP.Processors.Scalar
{
  partial class CalcScalarDlg
  {
    /// <summary>
    /// Required designer variable.
    /// </summary>
    private System.ComponentModel.IContainer components = null;

    /// <summary>
    /// Clean up any resources being used.
    /// </summary>
    /// <param name="disposing">true if managed resources should be disposed; otherwise, false.</param>
    protected override void Dispose(bool disposing)
    {
      if (disposing && (components != null))
      {
        components.Dispose();
      }
      base.Dispose(disposing);
    }

    #region Windows Form Designer generated code

    /// <summary>
    /// Required method for Designer support - do not modify
    /// the contents of this method with the code editor.
    /// </summary>
    private void InitializeComponent()
    {
      System.Windows.Forms.Label labelScalarMode;
      System.Windows.Forms.Label labelFilterType;
      System.Windows.Forms.Label labelOrder;
      System.Windows.Forms.Label labelLowFreq;
      System.Windows.Forms.Label labelHighFreq;
      this.btCancel = new System.Windows.Forms.Button();
      this.btOK = new System.Windows.Forms.Button();
      this.cbScalarMode = new System.Windows.Forms.ComboBox();
      this.cbFilterType = new System.Windows.Forms.ComboBox();
      this.numOrder = new System.Windows.Forms.NumericUpDown();
      this.numLowFreq = new System.Windows.Forms.NumericUpDown();
      this.numHighFreq = new System.Windows.Forms.NumericUpDown();
      labelScalarMode = new System.Windows.Forms.Label();
      labelFilterType = new System.Windows.Forms.Label();
      labelOrder = new System.Windows.Forms.Label();
      labelLowFreq = new System.Windows.Forms.Label();
      labelHighFreq = new System.Windows.Forms.Label();
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).BeginInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).BeginInit();
      this.SuspendLayout();
      // 
      // labelScalarMode
      // 
      labelScalarMode.AutoSize = true;
      labelScalarMode.Location = new System.Drawing.Point(30, 19);
      labelScalarMode.Name = "labelScalarMode";
      labelScalarMode.Size = new System.Drawing.Size(74, 13);
      labelScalarMode.TabIndex = 0;
      labelScalarMode.Text = "Тип скаляра:";
      // 
      // btCancel
      // 
      this.btCancel.DialogResult = System.Windows.Forms.DialogResult.Cancel;
      this.btCancel.Location = new System.Drawing.Point(67, 148);
      this.btCancel.Name = "btCancel";
      this.btCancel.Size = new System.Drawing.Size(80, 26);
      this.btCancel.TabIndex = 3;
      this.btCancel.Text = "Отмена";
      this.btCancel.UseVisualStyleBackColor = true;
      // 
      // btOK
      // 
      this.btOK.DialogResult = System.Windows.Forms.DialogResult.OK;
      this.btOK.Location = new System.Drawing.Point(167, 148);
      this.btOK.Name = "btOK";
      this.btOK.Size = new System.Drawing.Size(80, 26);
      this.btOK.TabIndex = 2;
      this.btOK.Text = "OK";
      this.btOK.UseVisualStyleBackColor = true;
      // 
      // cbScalarMode
      // 
      this.cbScalarMode.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbScalarMode.FormattingEnabled = true;
      this.cbScalarMode.Location = new System.Drawing.Point(122, 15);
      this.cbScalarMode.Name = "cbScalarMode";
      this.cbScalarMode.Size = new System.Drawing.Size(125, 21);
      this.cbScalarMode.TabIndex = 1;
      // 
      // labelFilterType
      // 
      labelFilterType.AutoSize = true;
      labelFilterType.Location = new System.Drawing.Point(29, 45);
      labelFilterType.Name = "labelFilterType";
      labelFilterType.Size = new System.Drawing.Size(75, 13);
      labelFilterType.TabIndex = 6;
      labelFilterType.Text = "Тип фильтра:";
      // 
      // cbFilterType
      // 
      this.cbFilterType.DropDownStyle = System.Windows.Forms.ComboBoxStyle.DropDownList;
      this.cbFilterType.Font = new System.Drawing.Font("Microsoft Sans Serif", 8.25F, System.Drawing.FontStyle.Regular, System.Drawing.GraphicsUnit.Point, ((byte)(204)));
      this.cbFilterType.FormattingEnabled = true;
      this.cbFilterType.Location = new System.Drawing.Point(122, 42);
      this.cbFilterType.Name = "cbFilterType";
      this.cbFilterType.Size = new System.Drawing.Size(125, 21);
      this.cbFilterType.TabIndex = 8;
      // 
      // labelOrder
      // 
      labelOrder.AutoSize = true;
      labelOrder.Location = new System.Drawing.Point(93, 73);
      labelOrder.Name = "labelOrder";
      labelOrder.Size = new System.Drawing.Size(100, 13);
      labelOrder.TabIndex = 12;
      labelOrder.Text = "Порядок фильтра:";
      // 
      // numOrder
      // 
      this.numOrder.Location = new System.Drawing.Point(201, 70);
      this.numOrder.Minimum = new decimal(new int[] {
            1,
            0,
            0,
            0});
      this.numOrder.Name = "numOrder";
      this.numOrder.Size = new System.Drawing.Size(46, 20);
      this.numOrder.TabIndex = 13;
      this.numOrder.Value = new decimal(new int[] {
            3,
            0,
            0,
            0});
      // 
      // labelLowFreq
      // 
      labelLowFreq.AutoSize = true;
      labelLowFreq.Location = new System.Drawing.Point(28, 99);
      labelLowFreq.Name = "labelLowFreq";
      labelLowFreq.Size = new System.Drawing.Size(113, 13);
      labelLowFreq.TabIndex = 7;
      labelLowFreq.Text = "Нижн.частота среза:";
      // 
      // numLowFreq
      // 
      this.numLowFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numLowFreq.Location = new System.Drawing.Point(155, 96);
      this.numLowFreq.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numLowFreq.Name = "numLowFreq";
      this.numLowFreq.Size = new System.Drawing.Size(92, 20);
      this.numLowFreq.TabIndex = 10;
      this.numLowFreq.ThousandsSeparator = true;
      this.numLowFreq.Value = new decimal(new int[] {
            5000,
            0,
            0,
            0});
      // 
      // labelHighFreq
      // 
      labelHighFreq.AutoSize = true;
      labelHighFreq.Location = new System.Drawing.Point(32, 127);
      labelHighFreq.Name = "labelHighFreq";
      labelHighFreq.Size = new System.Drawing.Size(109, 13);
      labelHighFreq.TabIndex = 9;
      labelHighFreq.Text = "Верх.частота среза:";
      // 
      // numHighFreq
      // 
      this.numHighFreq.Increment = new decimal(new int[] {
            500,
            0,
            0,
            0});
      this.numHighFreq.Location = new System.Drawing.Point(155, 123);
      this.numHighFreq.Maximum = new decimal(new int[] {
            1000000,
            0,
            0,
            0});
      this.numHighFreq.Name = "numHighFreq";
      this.numHighFreq.Size = new System.Drawing.Size(92, 20);
      this.numHighFreq.TabIndex = 11;
      this.numHighFreq.ThousandsSeparator = true;
      this.numHighFreq.Value = new decimal(new int[] {
            10000,
            0,
            0,
            0});
      // 
      // CalcScalarDlg
      // 
      this.AcceptButton = this.btOK;
      this.AutoScaleDimensions = new System.Drawing.SizeF(6F, 13F);
      this.AutoScaleMode = System.Windows.Forms.AutoScaleMode.Font;
      this.BackColor = System.Drawing.SystemColors.Info;
      this.CancelButton = this.btCancel;
      this.ClientSize = new System.Drawing.Size(264, 186);
      this.Controls.Add(labelFilterType);
      this.Controls.Add(this.cbFilterType);
      this.Controls.Add(labelOrder);
      this.Controls.Add(this.numOrder);
      this.Controls.Add(labelLowFreq);
      this.Controls.Add(this.numLowFreq);
      this.Controls.Add(labelHighFreq);
      this.Controls.Add(this.numHighFreq);
      this.Controls.Add(this.cbScalarMode);
      this.Controls.Add(labelScalarMode);
      this.Controls.Add(this.btCancel);
      this.Controls.Add(this.btOK);
      this.FormBorderStyle = System.Windows.Forms.FormBorderStyle.FixedToolWindow;
      this.KeyPreview = true;
      this.Name = "CalcScalarDlg";
      this.StartPosition = System.Windows.Forms.FormStartPosition.CenterParent;
      this.Text = "Расчет скаляра";
      this.Load += new System.EventHandler(this.CalcScalarDlg_Load);
      ((System.ComponentModel.ISupportInitialize)(this.numOrder)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numLowFreq)).EndInit();
      ((System.ComponentModel.ISupportInitialize)(this.numHighFreq)).EndInit();
      this.ResumeLayout(false);
      this.PerformLayout();

    }

    #endregion

    private System.Windows.Forms.Button btCancel;
    private System.Windows.Forms.Button btOK;
    private System.Windows.Forms.ComboBox cbScalarMode;
    private System.Windows.Forms.ComboBox cbFilterType;
    private System.Windows.Forms.NumericUpDown numOrder;
    private System.Windows.Forms.NumericUpDown numLowFreq;
    private System.Windows.Forms.NumericUpDown numHighFreq;
  }
}